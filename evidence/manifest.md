# 证据清单

| 验收项 | 证据文件 | 实测值 |
| --- | --- | --- |
| AC1 每段时长列合计 120–240 秒 | `docs/checks/duration.log` | 7 段逐段 150 / 180 / 160 / 170 / 200 / 165 / 150 秒，合计 1175 秒 |
| AC1 逐镜头时长明细 | `docs/checks/shots.csv` | 30 个镜头，时长列为整数秒 |
| AC2 第 5 段折扣超权限审批 | `docs/screenplay.md` 第 5 段镜头 S5-03 至 S5-05 | 折扣 8 折提示「超出业务员权限」，S5-04「折扣超出权限，触发主管审批」，S5-05 审批后金额锁定；旁白含「AI 不参与计算」 |
| AC3 第 6 段 AI 草稿复核队列 | `docs/screenplay.md` 第 6 段镜头 S6-03 至 S6-05 | 草稿进入复核队列（pending_review），主管确认发送后状态变 sent；旁白写明不能直接对外发送 |
| AC4 演示数据虚构与金额标注 | `docs/demo-data.md`、`docs/checks/ac-states.log` | 4 条线索、2 种房型、1 份报价单；金额行 10 条全部带「（虚构）」 |
| 校验脚本可复现 | `docs/checks/duration.log` | `node scripts/validate-duration.mjs .` 退出码 0，RESULT: PASS |
| 测试可复现 | `tests/validate.test.mjs` | `node --test tests/` 12 项通过、0 失败、退出码 0 |

所有日志由脚本在本次交付时现场生成，未手工改写。