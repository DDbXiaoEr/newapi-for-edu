# tools — AI 维护 MCP

仓库的维护性质工具目录。当前包含一个 Go 实现的 stdio MCP 服务，供 AI 客户端连接当前 New API 数据库进行运维操作。

## newapi-maintenance-mcp (`tools/mcp`)

- 传输协议：MCP over stdio（每行一个 JSON-RPC 消息，stdout 只输出协议内容，日志全部写入 stderr）。
- 数据库连接：启动时首次调用工具才懒加载，仅从环境变量读取 `SQL_DSN`（MySQL / PostgreSQL），不读取 `.env` 文件；由 MCP 客户端通过环境变量注入。与主程序使用同一份配置与定价校验逻辑。
- 可用环境变量：
  - `SQL_DSN`：必填，主数据库 DSN。

### 提供的工具

| 工具 | 说明 |
| --- | --- |
| `list_unpriced_models` | 列出已启用渠道中尚未设置价格的模型（与后台“未设置价格”判定一致：没有 `ModelPrice`/`ModelRatio` 且不是 `tiered_expr`）。 |
| `set_model_prices` | 批量设置/更新模型价格，单事务原子提交，任一条目失败全部回滚。 |
| `update_model_price` | 单独更新指定模型的价格，参数与批量工具中的单个条目一致。 |
| `get_model_pricing` | 查询模型当前已配置（`configured`）与生效（`effective`）定价。 |
| `get_peak_schedule` | 读取全局峰谷时段配置（总开关、时区、峰时时段、节假日谷价例外）。 |
| `update_peak_schedule` | 更新全局峰谷时段配置，支持部分更新与 `reset` 恢复默认；`periods`/`off_peak_date_ranges` 传入时整表替换，传 `[]` 清空。 |

价格字段说明：

- 推荐使用百万 token 美元单价：
  - `input_price_per_million`
  - `output_price_per_million`
  - `cache_read_price_per_million`
  - `cache_write_price_per_million`
  工具会按当前 `QuotaPerUnit` 自动换算为后台倍率（如输入 `$1.25/1M` -> `ModelRatio=0.625`）。
- 也可以直接使用后台原生字段：
  - `model_price`（按次固定美元价格）
  - `model_ratio`、`completion_ratio`、`cache_ratio`、`create_cache_ratio`、`image_ratio`、`audio_ratio`、`audio_completion_ratio`
  - `billing_mode`、`billing_expr`、`peak_fallback`、`plugin_billing_expr`
- 峰谷定价：
  - `billing_expr` 中可使用 `peak()` / `!peak()` 分支，例如 `peak() ? tier("peak", p * 3 + c * 9) : tier("off_peak", p * 1.5 + c * 4.5)`。
  - `peak_fallback` 用于设置全局峰谷开关关闭时该模型使用的价格（`peak` 或 `off_peak`，默认 `off_peak`；传空字符串清除设置）。
  - 全局峰谷时段通过 `get_peak_schedule` / `update_peak_schedule` 读取和配置：`enabled`、`timezone`（IANA）、`periods`（`days` 0=周日…6=周六，或 `date_ranges` 指定日期；`start`/`end` 为 `HH:MM`，结束可为 `24:00`，支持跨午夜）、`off_peak_date_ranges`（节假日等强制谷价日期）。
- 只传需要修改的字段时，会保留该模型其他已配置定价字段；`reset: true` 可重置为系统内置默认价格。

### 构建运行

```bash
# 直接运行（cwd 为仓库根目录，需要先通过环境变量注入 SQL_DSN）
SQL_DSN="root:password@tcp(localhost:3306)/newapi" go run ./tools/mcp

# 或通过 Makefile 编译为 build/newapi-mcp
make mcp_tools
SQL_DSN="root:password@tcp(localhost:3306)/newapi" ./build/newapi-mcp

# 或手动编译
go build -o bin/newapi-maintenance-mcp ./tools/mcp
SQL_DSN="root:password@tcp(localhost:3306)/newapi" ./bin/newapi-maintenance-mcp
```

### MCP 客户端配置示例

```json
{
  "mcpServers": {
    "newapi-maintenance": {
      "command": "go",
      "args": ["run", "./tools/mcp"],
      "cwd": "/path/to/newapi_2_-edu",
      "env": {
        "SQL_DSN": "root:password@tcp(localhost:3306)/newapi"
      }
    }
  }
}
```

或使用编译后的二进制：

```json
{
  "mcpServers": {
    "newapi-maintenance": {
      "command": "/path/to/newapi_2_-edu/bin/newapi-maintenance-mcp",
      "cwd": "/path/to/newapi_2_-edu",
      "env": {
        "SQL_DSN": "root:password@tcp(localhost:3306)/newapi"
      }
    }
  }
}
```

> 注意：`SQL_DSN` 不再从项目 `.env` 读取，必须由 MCP 客户端通过 `env` 注入（或自行在启动前 export）。

调用示例（`tools/call` 的 `arguments`）：

```json
{
  "name": "set_model_prices",
  "arguments": {
    "prices": [
      {
        "model_name": "gpt-5",
        "input_price_per_million": 1.25,
        "output_price_per_million": 10,
        "cache_read_price_per_million": 0.125
      },
      {
        "model_name": "dall-e-3",
        "model_price": 0.04
      }
    ]
  }
}
```
