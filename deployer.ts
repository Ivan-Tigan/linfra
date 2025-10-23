import { SSHClient } from "./ssh.ts";
import { Project, Server } from "./types.ts";

export class Deployer {
  private ssh: SSHClient;

  constructor(server: Server) {
    this.ssh = new SSHClient(server.address, server.password);
  }

  async deployProject(project: Project): Promise<boolean> {
    const projectName = project.repository
      ? `${project.repository}@${project.branch}`
      : project.folder;
    console.log(`\n📦 Deploying project: ${projectName}`);

    // Determine namespace - use custom if provided, otherwise generate from repo/folder
    let namespace: string;
    if (project.namespace) {
      // Use custom namespace if provided
      namespace = project.namespace;
    } else if (project.repository && project.branch) {
      const repoName = project.repository.split("/").pop() || "repo";
      namespace = `${repoName}_${project.branch}`.replace(/[^a-zA-Z0-9_]/g, "_");
    } else {
      // Use folder name as namespace
      namespace = project.folder.split("/").pop()?.replace(/[^a-zA-Z0-9_]/g, "_") || "project";
    }

    // Ensure folder exists
    console.log(`  → Ensuring folder exists...`);
    await this.ssh.exec(`mkdir -p ${project.folder}`);

    // If repository is specified, clone/pull
    if (project.repository && project.branch) {
      const checkFolder = await this.ssh.exec(`test -d ${project.folder}/.git && echo "exists" || echo "not_exists"`);
      const isGitRepo = checkFolder.stdout.trim() === "exists";

      // Determine the git URL format
      let gitUrl: string;
      if (project.repository.startsWith("git@") || project.repository.startsWith("ssh://")) {
        // Already SSH format
        gitUrl = project.repository;
      } else if (project.repository.includes("://")) {
        // Already has protocol (http:// or https://)
        gitUrl = project.repository;
      } else {
        // Convert github.com/user/repo to git@github.com:user/repo.git
        const parts = project.repository.split("/");
        if (parts.length >= 3) {
          const domain = parts[0];
          const user = parts[1];
          const repo = parts[2];
          gitUrl = `git@${domain}:${user}/${repo}.git`;
        } else {
          // Fallback to HTTPS
          gitUrl = `https://${project.repository}`;
        }
      }

      if (!isGitRepo) {
        console.log(`  → Cloning repository...`);
        const cloneResult = await this.ssh.exec(
          `GIT_SSH_COMMAND='ssh -i ~/.ssh/id_ed25519_github -o StrictHostKeyChecking=no' git clone -b ${project.branch} ${gitUrl} ${project.folder}`
        );

        if (!cloneResult.success) {
          console.error(`  ✗ Failed to clone repository: ${cloneResult.stderr}`);
          return false;
        }
        console.log(`  ✓ Repository cloned successfully`);
      } else {
        console.log(`  → Pulling latest changes...`);
        const pullResult = await this.ssh.exec(
          `cd ${project.folder} && GIT_SSH_COMMAND='ssh -i ~/.ssh/id_ed25519_github -o StrictHostKeyChecking=no' git fetch origin ${project.branch} && git reset --hard origin/${project.branch}`
        );

        if (!pullResult.success) {
          console.error(`  ✗ Failed to pull repository: ${pullResult.stderr}`);
          return false;
        }
        console.log(`  ✓ Repository updated successfully`);
      }
    }

    // Write project files
    if (project.files.length > 0) {
      console.log(`  → Writing ${project.files.length} file(s)...`);
      for (const file of project.files) {
        const filePath = `${project.folder}/${file.path}`;
        const writeResult = await this.ssh.writeRemoteFile(filePath, file.content);

        if (!writeResult) {
          console.error(`  ✗ Failed to write file: ${file.path}`);
          return false;
        }
      }
      console.log(`  ✓ Files written successfully`);
    }

    // Write environment file if there are environment variables
    if (project.environment) {
      console.log(`  → Writing environment file...`);
      const envPath = `${project.folder}/.env`;
      const writeResult = await this.ssh.writeRemoteFile(envPath, project.environment);

      if (!writeResult) {
        console.error(`  ✗ Failed to write environment file`);
        return false;
      }
      console.log(`  ✓ Environment file written successfully`);
    }

    // Check if docker-compose.yml exists
    const checkCompose = await this.ssh.exec(`test -f ${project.folder}/docker-compose.yml && echo "exists" || echo "not_exists"`);
    const composeExists = checkCompose.stdout.trim() === "exists";

    if (!composeExists) {
      console.error(`  ✗ docker-compose.yml not found in ${project.folder}`);
      return false;
    }

    // Deploy with docker compose
    console.log(`  → Starting Docker Compose with namespace: ${namespace}...`);
    const composeResult = await this.ssh.exec(
      `cd ${project.folder} && docker compose -p ${namespace} up -d --build`,
      true  // Use sudo for docker commands
    );

    if (!composeResult.success) {
      console.error(`  ✗ Failed to start Docker Compose: ${composeResult.stderr}`);
      return false;
    }

    console.log(`  ✓ Docker Compose started successfully`);
    return true;
  }

  async deployAll(projects: Project[]): Promise<boolean> {
    // Deploy all projects
    for (const project of projects) {
      const success = await this.deployProject(project);
      if (!success) {
        const projectName = project.repository
          ? `${project.repository}@${project.branch}`
          : project.folder;
        console.error(`\n✗ Failed to deploy project: ${projectName}`);
        return false;
      }
    }

    return true;
  }
}
