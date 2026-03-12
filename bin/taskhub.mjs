#!/usr/bin/env node

/**
 * TaskHub CLI - Agent interface to TaskHub
 *
 * Usage:
 *   taskhub create "任务标题" --desc "描述" --priority high --assignee auth-manager
 *   taskhub status <task-id> analyzing
 *   taskhub assign <task-id> auth-manager
 *   taskhub list --agent auth-manager
 *   taskhub get <task-id>
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const DEFAULT_HOST = 'localhost:3001';

const COMMANDS = {
  create: 'create',
  status: 'update_status',
  assign: 'assign',
  list: 'list',
  get: 'get',
  agents: 'agents',
};

function getDataDir() {
  const home = process.env.HOME || process.env.USERPROFILE;
  return join(home, '.openclaw', 'task');
}

function loadConfig() {
  const dataDir = getDataDir();
  try {
    const orgPath = join(dataDir, 'org.json');
    const org = JSON.parse(readFileSync(orgPath, 'utf-8'));
    return { dataDir, org };
  } catch {
    return { dataDir, org: null };
  }
}

async function httpRequest(path, body) {
  const host = process.env.TASKHUB_HOST || DEFAULT_HOST;
  const url = `http://${host}${path}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Actor': process.env.TASKHUB_AGENT || 'cli',
    },
    body: JSON.stringify(body),
  });

  const result = await response.json();
  if (!result.success) {
    console.error('Error:', result.error);
    process.exit(1);
  }
  return result.data;
}

async function cmdCreate(args) {
  const title = args._[0];
  if (!title) {
    console.error('Usage: taskhub create "标题" [--desc 描述] [--priority high|medium|low] [--assignee agent-id]');
    process.exit(1);
  }

  const desc = args.desc || args.d || '';
  const priority = args.priority || args.p || 'medium';
  const assignee = args.assignee || args.a || null;
  const delegation = args.chain ? args.chain.split(',') : [];

  const data = await httpRequest('/api/tasks/tool', {
    action: 'create',
    title,
    description: desc,
    priority,
    assigneeId: assignee,
    delegationChain: delegation,
  });

  console.log('✓ Task created:', data.id);
  console.log('  Title:', data.title);
  console.log('  Status:', data.status);
  if (assignee) {
    console.log('  Assigned to:', assignee);
  }
  return data;
}

async function cmdStatus(args) {
  const taskId = args._[0];
  const status = args._[1];

  if (!taskId || !status) {
    console.error('Usage: taskhub status <task-id> <status>');
    console.error('  Status: created, assigned, analyzing, waiting_review, reviewing, approved, rejected, modified, executing, completed, partial, failed, blocked');
    process.exit(1);
  }

  const data = await httpRequest('/api/tasks/tool', {
    action: 'update_status',
    task_id: taskId,
    status,
  });

  console.log('✓ Status updated:', status);
  console.log('  Task:', data.id);
  return data;
}

async function cmdAssign(args) {
  const taskId = args._[0];
  const assignee = args._[1];

  if (!taskId || !assignee) {
    console.error('Usage: taskhub assign <task-id> <agent-id>');
    process.exit(1);
  }

  const data = await httpRequest('/api/tasks/tool', {
    action: 'assign',
    task_id: taskId,
    assigneeId: assignee,
  });

  console.log('✓ Task assigned to:', assignee);
  console.log('  Task:', data.id);
  return data;
}

async function cmdList(args) {
  const agentId = args.agent || args.a;

  const data = await httpRequest('/api/tasks/tool', {
    action: agentId ? 'list_by_agent' : 'list',
    assigneeId: agentId,
  });

  if (data.length === 0) {
    console.log('No tasks found');
    return;
  }

  console.log(`Found ${data.length} task(s):\n`);
  for (const task of data) {
    const priorityIcon = { high: '🔴', medium: '🟡', low: '🟢' }[task.priority];
    console.log(`  ${priorityIcon} [${task.status}] ${task.title}`);
    console.log(`    ID: ${task.id}`);
    if (task.assigneeId) console.log(`    Assignee: ${task.assigneeId}`);
    console.log();
  }
}

async function cmdGet(args) {
  const taskId = args._[0];

  if (!taskId) {
    console.error('Usage: taskhub get <task-id>');
    process.exit(1);
  }

  const data = await httpRequest('/api/tasks/tool', {
    action: 'get',
    task_id: taskId,
  });

  if (!data) {
    console.error('Task not found');
    process.exit(1);
  }

  console.log('Task:', data.title);
  console.log('ID:', data.id);
  console.log('Status:', data.status);
  console.log('Priority:', data.priority);
  console.log('Created by:', data.createdBy);
  if (data.assigneeId) console.log('Assignee:', data.assigneeId);
  if (data.delegationChain.length) console.log('Chain:', data.delegationChain.join(' → '));
  console.log('\nLogs:');
  for (const log of data.logs.slice(-5)) {
    console.log(`  ${new Date(log.timestamp).toLocaleString()} - ${log.action} by ${log.actor}`);
  }
}

async function cmdAgents(args) {
  const { dataDir } = loadConfig();
  const host = process.env.TASKHUB_HOST || DEFAULT_HOST;

  // Try to get from API first
  try {
    const response = await fetch(`http://${host}/api/agents`);
    const result = await response.json();
    if (result.success && result.data.length > 0) {
      console.log('Registered agents:\n');
      for (const agent of result.data) {
        const statusIcon = { online: '🟢', offline: '⚪', busy: '🟡' }[agent.status];
        console.log(`  ${statusIcon} ${agent.id} (${agent.name}) - ${agent.role}`);
      }
      return;
    }
  } catch {}

  // Fallback to org.json
  const { org } = loadConfig();
  if (org && org.agents) {
    console.log('Known agents (from org.json):\n');
    for (const [id, info] of Object.entries(org.agents)) {
      console.log(`  ${id}: ${info.name} - ${info.description}`);
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log(`
TaskHub CLI - Task management for OpenClaw agents

Usage:
  taskhub create "标题" [options]     Create a new task
  taskhub status <id> <status>        Update task status
  taskhub assign <id> <agent>         Assign task to agent
  taskhub list [--agent <id>]         List tasks
  taskhub get <id>                    Get task details
  taskhub agents                       List known agents

Options:
  --desc, -d <text>      Description
  --priority, -p <level> Priority: high, medium, low
  --assignee, -a <agent> Assignee agent ID
  --chain <ids>          Delegation chain (comma-separated)

Examples:
  taskhub create "部署新功能" --priority high --assignee deployment-works
  taskhub status abc123 analyzing
  taskhub list --agent auth-manager

Environment:
  TASKHUB_HOST      API host (default: localhost:3001)
  TASKHUB_AGENT     Agent ID for X-Actor header
`);
    process.exit(0);
  }

  const cmd = args[0];
  const cmdArgs = args.slice(1);

  // Parse simple flags
  const parsed = { _: [] };
  for (let i = 0; i < cmdArgs.length; i++) {
    const arg = cmdArgs[i];
    if (arg.startsWith('--')) {
      const key = arg.replace('--', '').replace(/-/g, '_');
      const next = cmdArgs[i + 1];
      if (next && !next.startsWith('-')) {
        parsed[key] = next;
        i++;
      } else {
        parsed[key] = true;
      }
    } else if (arg.startsWith('-')) {
      const key = arg.replace(/^-/, '').replace(/-/g, '_');
      const next = cmdArgs[i + 1];
      if (next && !next.startsWith('-')) {
        parsed[key] = next;
        i++;
      } else {
        parsed[key] = true;
      }
    } else {
      parsed._.push(arg);
    }
  }

  switch (cmd) {
    case 'create':
    case 'c':
      cmdCreate(parsed);
      break;
    case 'status':
    case 's':
      cmdStatus(parsed);
      break;
    case 'assign':
      cmdAssign(parsed);
      break;
    case 'list':
    case 'ls':
      cmdList(parsed);
      break;
    case 'get':
    case 'g':
      cmdGet(parsed);
      break;
    case 'agents':
      cmdAgents(parsed);
      break;
    default:
      console.error(`Unknown command: ${cmd}`);
      process.exit(1);
  }
}

main();
