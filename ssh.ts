export class SSHClient {
  private address: string;
  private password?: string;

  constructor(address: string, password?: string) {
    this.address = address;
    this.password = password;
  }

  private buildSSHCommand(command: string): string[] {
    if (this.password) {
      return ["sshpass", "-p", this.password, "ssh", "-o", "StrictHostKeyChecking=no", this.address, command];
    } else {
      return ["ssh", "-o", "StrictHostKeyChecking=no", this.address, command];
    }
  }

  async exec(command: string, useSudo: boolean = false): Promise<{ stdout: string; stderr: string; success: boolean }> {
    // Wrap command with sudo if requested (executes on remote server)
    // Use $HOME instead of ~ to preserve user's home directory when using sudo
    const finalCommand = useSudo
      ? `sudo -E bash -c '${command.replace(/'/g, "'\\''")}'`
      : command;
    const cmd = this.buildSSHCommand(finalCommand);

    console.log(`  → Executing: ${command}`);

    const process = new Deno.Command(cmd[0], {
      args: cmd.slice(1),
      stdout: "piped",
      stderr: "piped",
    });

    const { code, stdout, stderr } = await process.output();
    const stdoutStr = new TextDecoder().decode(stdout);
    const stderrStr = new TextDecoder().decode(stderr);

    return {
      stdout: stdoutStr,
      stderr: stderrStr,
      success: code === 0,
    };
  }

  async uploadFile(localPath: string, remotePath: string): Promise<boolean> {
    console.log(`  → Uploading ${localPath} to ${remotePath}`);

    const scpCmd = this.password
      ? ["sshpass", "-p", this.password, "scp", "-o", "StrictHostKeyChecking=no", localPath, `${this.address}:${remotePath}`]
      : ["scp", "-o", "StrictHostKeyChecking=no", localPath, `${this.address}:${remotePath}`];

    const process = new Deno.Command(scpCmd[0], {
      args: scpCmd.slice(1),
      stdout: "piped",
      stderr: "piped",
    });

    const { code } = await process.output();
    return code === 0;
  }

  async writeRemoteFile(remotePath: string, content: string): Promise<boolean> {
    // Use cat with heredoc, but don't quote the path to allow tilde expansion
    const command = `cat > ${remotePath} << 'LINFRA_EOF'
${content}
LINFRA_EOF`;

    const result = await this.exec(command);
    return result.success;
  }
}
