# 证据清单

| 验收项 | 证据文件 | 实测值 |
| --- | --- | --- |
| AC1 7 段合计 120–240 秒 | `docs/checks/duration.log` | 193 秒，7 段逐段 28 / 26 / 24 / 27 / 33 / 30 / 25 秒 |
| AC1 逐镜头时长明细 | `docs/checks/shots.csv` | 31 个镜头，时长列为整数秒 |
| AC2 第 5 段折扣超权限审批 | `docs/screenplay.md` 第 5 段镜头 5-4 | 画面含「折扣超出权限，触发主管审批」，旁白含「折扣超出权限」「主管审批」 |
| AC3 第 6 段 AI 草稿复核队列 | `docs/screenplay.md` 第 6 段镜头 6-3 / 6-4 / 6-5 | 草稿进入复核队列，主管确认后发送按钮才可用，旁白写明 AI 输出不得直接对外发送 |
| AC4 演示数据虚构与金额标注 | `docs/demo-data.md`、`docs/checks/ac-states.log` | 4 条线索、2 种房型、1 份报价单；金额行 6 条全部带「（虚构）」 |
| 校验脚本可复现 | `docs/checks/duration.log` | `node scripts/validate-duration.mjs .` 退出码 0，RESULT: PASS |
| 测试可复现 | `tests/validate.test.mjs` | `node --test tests/` 7 项通过、0 失败、退出码 0 |

所有日志由脚本在本次交付时现场生成，未手工改写。