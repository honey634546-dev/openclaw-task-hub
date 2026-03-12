# TaskHub 工具定义

将以下内容添加到你的 Agent 的 `TOOLS.md` 中，让 Agent 可以管理任务。

## 任务流转规则

```
创建任务 → 分配给 Agent → Agent 分析 → 等待审核 → 审核通过/拒绝 → 执行 → 完成
```

## 团队任务关系

```
尚书省 (orchestrator-main)
    ├── 中书省 (channel-routing) - 消息路由
    ├── 户部 (memory-controller) - 记忆管理
    ├── 兵部 (bingbu-defense) - 安全防御
    ├── 工部 (deployment-works) - 部署工程
    ├── 吏部 (auth-manager) - 认证授权
    └── 刑部 (reviewer-critic) - 审核评审
```

---

## 工具使用示例

### 1. 创建任务并分配

```json
{
  "tool": "task_hub",
  "input": {
    "action": "create",
    "title": "优化认证流程",
    "description": "检查 auth-manager 的认证逻辑",
    "priority": "high",
    "assigneeId": "auth-manager",
    "delegationChain": ["orchestrator-main"]
  }
}
```

### 2. 更新任务状态

```json
{
  "tool": "task_hub",
  "input": {
    "action": "update_status",
    "task_id": "xxx-xxx",
    "status": "analyzing"
  }
}
```

### 3. 委派任务给下游 Agent

```json
{
  "tool": "task_hub",
  "input": {
    "action": "delegate",
    "task_id": "xxx-xxx",
    "to_agent": "deployment-works",
    "note": "需要部署到生产环境"
  }
}
```

---

## 状态说明

| 状态 | 说明 | 下一个状态 |
|------|------|-----------|
| created | 任务创建 | assigned, blocked |
| assigned | 已分配 | analyzing |
| analyzing | 分析中 | waiting_review |
| waiting_review | 待审核 | reviewing |
| reviewing | 审核中 | approved, rejected, modified |
| approved | 已批准 | executing |
| rejected | 已拒绝 | created, modified |
| executing | 执行中 | completed, partial, failed |
| completed | 已完成 | - |
| partial | 部分完成 | executing, completed |
| failed | 失败 | executing, created |

---

## API 端点

- 基础 URL: `http://localhost:3001`
- 创建任务: `POST /api/tasks`
- 分配任务: `POST /api/tasks/:id/assign`
- 更新状态: `POST /api/tasks/:id/status`
- 查看任务: `GET /api/tasks/:id`
- 列出任务: `GET /api/tasks`
