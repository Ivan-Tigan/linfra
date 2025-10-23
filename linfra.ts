#!/usr/bin/env -S deno run --allow-all
/**
 * linfra - Infrastructure as Code CLI
 * Simple declarative infrastructure deployment via XML
 */

import { parseArgs } from "jsr:@std/cli/parse-args";

// ============================================================================
// Types
// ============================================================================

interface ProjectFile {
  path: string;
  content: string;
}

interface Project {
  repository?: string;
  branch?: string;
  folder: string;
  namespace?: string;
  files: ProjectFile[];
}

interface Server {
  address: string;
  password?: string;
  projects: Project[];
}

// ============================================================================
// SSH Client
// ============================================================================

class SSH {
  constructor(private address: string, private password?: string) {}

  async exec(cmd: string, useSudo = false): Promise<{ ok: boolean; out: string; err: string }> {
    const command = useSudo ? `sudo -E bash -c '${cmd.replace(/'/g, "'\\''")}'` : cmd;
    const sshCmd = this.password
      ? ["sshpass", "-p", this.password, "ssh", "-o", "StrictHostKeyChecking=no", this.address, command]
      : ["ssh", "-o", "StrictHostKeyChecking=no", this.address, command];

    const proc = new Deno.Command(sshCmd[0], {
      args: sshCmd.slice(1),
      stdout: "piped",
      stderr: "piped",
    });

    const { code, stdout, stderr } = await proc.output();
    return {
      ok: code === 0,
      out: new TextDecoder().decode(stdout),
      err: new TextDecoder().decode(stderr),
    };
  }

  async writeFile(path: string, content: string): Promise<boolean> {
    const result = await this.exec(`cat > ${path} << 'LINFRA_EOF'\n${content}\nLINFRA_EOF`);
    return result.ok;
  }
}

// ============================================================================
// Parser
// ============================================================================

function parseXML(xmlContent: string): Server[] {
  const servers: Server[] = [];

  // Use regex-based parsing (simpler and more reliable for our XML structure)
  const serverRegex = /<server\s+([^>]+)>([\s\S]*?)<\/server>/g;
  let serverMatch;

  while ((serverMatch = serverRegex.exec(xmlContent)) !== null) {
    const serverAttrs = serverMatch[1];
    const serverContent = serverMatch[2];

    const address = serverAttrs.match(/address="([^"]+)"/)?.[1];
    const password = serverAttrs.match(/password="([^"]+)"/)?.[1];
    if (!address) throw new Error("Server must have address");

    const projects: Project[] = [];
    const projectRegex = /<project\s+([\s\S]*?)(?:\/>|>([\s\S]*?)<\/project>)/g;
    let projectMatch;

    while ((projectMatch = projectRegex.exec(serverContent)) !== null) {
      const projectAttrs = projectMatch[1];
      const projectContent = projectMatch[2] || "";

      const repository = projectAttrs.match(/repository="([^"]+)"/)?.[1];
      const branch = projectAttrs.match(/branch="([^"]+)"/)?.[1] || (repository ? "main" : undefined);
      const folder = projectAttrs.match(/folder="([^"]+)"/)?.[1];
      const namespace = projectAttrs.match(/namespace="([^"]+)"/)?.[1];
      if (!folder) throw new Error("Project must have folder");

      // Extract files
      const files: ProjectFile[] = [];
      const fileRegex = /<file\s+path="([^"]+)">([\s\S]*?)<\/file>/g;
      let fileMatch;
      while ((fileMatch = fileRegex.exec(projectContent)) !== null) {
        files.push({ path: fileMatch[1], content: fileMatch[2].trim() });
      }

      projects.push({ repository, branch, folder, namespace, files });
    }

    servers.push({ address, password, projects });
  }

  return servers;
}

// ============================================================================
// Live Status Display
// ============================================================================

const LOGO = `
╦  ╦╔╗╔╔═╗╦═╗╔═╗
║  ║║║║╠╣ ╠╦╝╠═╣
╩═╝╩╝╚╝╚  ╩╚═╩ ╩
`;

interface ProjectStatus {
  name: string;
  steps: string[];
  error?: string;
}

const deploymentState: Map<string, ProjectStatus> = new Map();

function renderStatus() {
  // Clear console
  console.clear();

  console.log(LOGO);
  console.log(`${"=".repeat(60)}\n`);

  // Render each project status
  for (const project of deploymentState.values()) {
    console.log(`📦 ${project.name}`);
    for (const step of project.steps) {
      console.log(`   ${step}`);
    }
    if (project.error) {
      console.log(`   ✗ ${project.error}`);
    }
  }
}

function updateProjectStatus(key: string, name: string, status: string, error?: string) {
  const existing = deploymentState.get(key);
  const steps = existing ? [...existing.steps, status] : [status];
  deploymentState.set(key, { name, steps, error });
  renderStatus();
}

// ============================================================================
// Deployer
// ============================================================================

async function deployProject(ssh: SSH, project: Project): Promise<boolean> {
  const name = project.repository ? `${project.repository}@${project.branch}` : project.folder;
  const key = name;

  // Determine namespace
  const namespace = project.namespace ||
    (project.repository
      ? `${project.repository.split("/").pop()}_${project.branch}`.replace(/[^a-zA-Z0-9_]/g, "_")
      : project.folder.split("/").pop()?.replace(/[^a-zA-Z0-9_]/g, "_") || "project");

  updateProjectStatus(key, name, "⏳ Initializing...");

  // Create folder
  await ssh.exec(`mkdir -p ${project.folder}`);

  // Git clone/pull if repository specified
  if (project.repository && project.branch) {
    const hasGit = (await ssh.exec(`test -d ${project.folder}/.git && echo 1`)).out.trim() === "1";
    const gitUrl = project.repository.startsWith("git@") || project.repository.includes("://")
      ? project.repository
      : `git@${project.repository.replace("/", ":")}${project.repository.endsWith(".git") ? "" : ".git"}`;

    const gitCmd = `GIT_SSH_COMMAND='ssh -i ~/.ssh/id_ed25519_github -o StrictHostKeyChecking=no'`;

    if (!hasGit) {
      updateProjectStatus(key, name, "↓ Cloning repository...");
      const result = await ssh.exec(`${gitCmd} git clone -b ${project.branch} ${gitUrl} ${project.folder}`);
      if (!result.ok) {
        updateProjectStatus(key, name, "✗ Failed", `Clone failed: ${result.err}`);
        return false;
      }
    } else {
      updateProjectStatus(key, name, "↻ Pulling latest changes...");
      const result = await ssh.exec(
        `cd ${project.folder} && ${gitCmd} git fetch origin ${project.branch} && git checkout ${project.branch} && git reset --hard origin/${project.branch}`
      );
      if (!result.ok) {
        updateProjectStatus(key, name, "✗ Failed", `Pull failed: ${result.err}`);
        return false;
      }
    }
  }

  // Write files
  if (project.files.length > 0) {
    updateProjectStatus(key, name, `✎ Writing ${project.files.length} file(s)...`);
    for (const file of project.files) {
      const ok = await ssh.writeFile(`${project.folder}/${file.path}`, file.content);
      if (!ok) {
        updateProjectStatus(key, name, "✗ Failed", `Failed to write ${file.path}`);
        return false;
      }
    }
  }

  // Check docker-compose.yml exists
  const hasCompose = (await ssh.exec(`test -f ${project.folder}/docker-compose.yml && echo 1`)).out.trim() === "1";
  if (!hasCompose) {
    updateProjectStatus(key, name, "✗ Failed", "No docker-compose.yml found");
    return false;
  }

  // Docker compose up
  updateProjectStatus(key, name, `⚡ Starting (namespace: ${namespace})...`);
  const result = await ssh.exec(`cd ${project.folder} && docker compose -p ${namespace} up -d --build --pull always`, true);
  if (!result.ok) {
    updateProjectStatus(key, name, "✗ Failed", `Docker failed: ${result.err}`);
    return false;
  }

  updateProjectStatus(key, name, "✓ Success");
  return true;
}

async function ensureDependencies(ssh: SSH, serverAddress: string): Promise<boolean> {
  // Check if Docker is installed
  const dockerCheck = await ssh.exec("which docker");
  if (!dockerCheck.ok) {
    console.log(`\n⚠️  Docker not found on ${serverAddress}, installing...`);
    const installResult = await ssh.exec(
      "curl -fsSL https://get.docker.com | sh",
      true
    );
    if (!installResult.ok) {
      console.error(`\n✗ Failed to install Docker: ${installResult.err}`);
      return false;
    }

    // Enable and start Docker
    await ssh.exec("systemctl enable docker && systemctl start docker", true);
    console.log(`✓ Docker installed and started`);
  }

  // Verify Docker Compose is available (should be included with Docker 20.10+)
  const composeCheck = await ssh.exec("docker compose version");
  if (!composeCheck.ok) {
    console.error(`\n✗ Docker Compose not available after installation`);
    return false;
  }

  return true;
}

async function deploy(server: Server): Promise<{ server: string; success: boolean; error?: string }> {
  const ssh = new SSH(server.address, server.password);

  // Ensure dependencies
  const depsOk = await ensureDependencies(ssh, server.address);
  if (!depsOk) {
    return { server: server.address, success: false, error: "Failed to install dependencies" };
  }

  // Deploy all projects in parallel
  const results = await Promise.all(
    server.projects.map(project =>
      deployProject(ssh, project)
        .then(ok => ({ ok, project }))
        .catch(err => ({ ok: false, project, error: err.message }))
    )
  );

  // Check if any failed
  const failed = results.find(r => !r.ok);
  if (failed) {
    const name = failed.project.repository
      ? `${failed.project.repository}@${failed.project.branch}`
      : failed.project.folder;
    return { server: server.address, success: false, error: `Failed to deploy ${name}` };
  }

  return { server: server.address, success: true };
}

// ============================================================================
// CLI
// ============================================================================

async function main() {
  const args = parseArgs(Deno.args, {
    string: ["file"],
    default: { file: "../infrastructure.xml" },
  });

  if (args._[0] !== "up") {
    console.log(LOGO);
    console.log("Usage: linfra up [--file <path>]");
    Deno.exit(args._[0] ? 1 : 0);
  }

  try {
    const xml = await Deno.readTextFile(args.file as string);
    const servers = parseXML(xml);

    // Initialize all projects in state
    for (const server of servers) {
      for (const project of server.projects) {
        const name = project.repository ? `${project.repository}@${project.branch}` : project.folder;
        deploymentState.set(name, { name, steps: ["⏳ Queued..."] });
      }
    }
    renderStatus();

    // Deploy all servers in parallel
    const results = await Promise.all(servers.map(deploy));

    // Check for failures
    const failures = results.filter(r => !r.success);

    // Final render
    console.log(`\n${"=".repeat(60)}`);
    if (failures.length > 0) {
      console.log(`❌ Deployment failed on ${failures.length} server(s):`);
      failures.forEach(f => console.log(`  - ${f.server}: ${f.error}`));
      console.log(`${"=".repeat(60)}\n`);
      Deno.exit(1);
    }

    console.log(`✅ All deployments successful`);
    console.log(`${"=".repeat(60)}\n`);
  } catch (error) {
    console.error(`\n❌ Error: ${(error as Error).message}`);
    Deno.exit(1);
  }
}

if (import.meta.main) main();
