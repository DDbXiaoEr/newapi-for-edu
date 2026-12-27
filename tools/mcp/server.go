package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"strings"
	"sync"

	"github.com/QuantumNous/new-api/common"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type toolResult struct {
	Content []toolContent `json:"content"`
	IsError bool          `json:"isError,omitempty"`
}

type toolContent struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

type tool struct {
	Name        string
	Description string
	InputSchema map[string]any
	Handler     func(args json.RawMessage) (any, error)
}

type server struct {
	in    io.Reader
	out   io.Writer
	outMu sync.Mutex
	tools map[string]*tool
	order []*tool
}

func newServer(in io.Reader, out io.Writer) *server {
	s := &server{in: in, out: out, tools: make(map[string]*tool)}
	s.registerPricingTools()
	s.registerPeakScheduleTools()
	return s
}

func (s *server) addTool(t *tool) {
	s.tools[t.Name] = t
	s.order = append(s.order, t)
}

func (s *server) run() error {
	reader := bufio.NewReader(s.in)
	for {
		line, err := reader.ReadString('\n')
		if len(strings.TrimSpace(line)) > 0 {
			s.handleLine([]byte(line))
		}
		if err != nil {
			if err == io.EOF {
				return nil
			}
			return err
		}
	}
}

func (s *server) handleLine(line []byte) {
	var req rpcRequest
	if err := common.Unmarshal(line, &req); err != nil {
		s.writeResponse(rpcResponse{
			JSONRPC: "2.0",
			ID:      json.RawMessage("null"),
			Error:   &rpcError{Code: -32700, Message: "parse error: " + err.Error()},
		})
		return
	}
	if req.JSONRPC == "" {
		req.JSONRPC = "2.0"
	}
	// Notifications have no id and must not receive a response.
	if req.ID == nil {
		return
	}
	result, rpcErr := s.handleRequest(&req)
	if rpcErr != nil {
		s.writeResponse(rpcResponse{JSONRPC: "2.0", ID: req.ID, Error: rpcErr})
		return
	}
	s.writeResponse(rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: result})
}

func (s *server) handleRequest(req *rpcRequest) (any, *rpcError) {
	switch req.Method {
	case "initialize":
		return s.initializeResult(req.Params), nil
	case "ping":
		return map[string]any{}, nil
	case "shutdown":
		return map[string]any{}, nil
	case "tools/list":
		tools := make([]map[string]any, 0, len(s.order))
		for _, item := range s.order {
			tools = append(tools, map[string]any{
				"name":        item.Name,
				"description": item.Description,
				"inputSchema": item.InputSchema,
			})
		}
		return map[string]any{"tools": tools}, nil
	case "tools/call":
		return s.callTool(req.Params)
	default:
		return nil, &rpcError{Code: -32601, Message: "method not found: " + req.Method}
	}
}

func (s *server) initializeResult(params json.RawMessage) map[string]any {
	protocolVersion := "2024-11-05"
	var initParams struct {
		ProtocolVersion string `json:"protocolVersion"`
	}
	if len(params) > 0 {
		_ = common.Unmarshal(params, &initParams)
		if strings.TrimSpace(initParams.ProtocolVersion) != "" {
			protocolVersion = initParams.ProtocolVersion
		}
	}
	return map[string]any{
		"protocolVersion": protocolVersion,
		"capabilities": map[string]any{
			"tools": map[string]any{},
		},
		"serverInfo": map[string]any{
			"name":    "newapi-maintenance-mcp",
			"version": common.Version,
		},
		"instructions": "New API 维护工具（stdio）。可用于查询未设置价格的模型、批量或单独设置模型价格（含 billing_expr 峰谷表达式与 peak_fallback），以及读取和配置全局峰谷时段（get_peak_schedule / update_peak_schedule）。价格单位与后台模型定价保持一致，支持按百万 token 美元价格自动换算倍率。",
	}
}

func (s *server) callTool(params json.RawMessage) (any, *rpcError) {
	var call struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if err := common.Unmarshal(params, &call); err != nil {
		return nil, &rpcError{Code: -32602, Message: "invalid tools/call params: " + err.Error()}
	}
	item, ok := s.tools[call.Name]
	if !ok {
		return nil, &rpcError{Code: -32602, Message: "unknown tool: " + call.Name}
	}
	args := call.Arguments
	if len(args) == 0 {
		args = json.RawMessage("{}")
	}
	result, err := item.Handler(args)
	if err != nil {
		return toolResult{
			Content: []toolContent{{Type: "text", Text: err.Error()}},
			IsError: true,
		}, nil
	}
	encoded, err := common.Marshal(result)
	if err != nil {
		return toolResult{
			Content: []toolContent{{Type: "text", Text: fmt.Sprintf("encode result: %v", err)}},
			IsError: true,
		}, nil
	}
	return toolResult{
		Content: []toolContent{{Type: "text", Text: string(encoded)}},
	}, nil
}

func (s *server) writeResponse(resp rpcResponse) {
	encoded, err := common.Marshal(resp)
	if err != nil {
		encoded = []byte(`{"jsonrpc":"2.0","id":null,"error":{"code":-32603,"message":"encode response failed"}}`)
	}
	s.outMu.Lock()
	defer s.outMu.Unlock()
	_, _ = fmt.Fprintf(s.out, "%s\n", encoded)
}
