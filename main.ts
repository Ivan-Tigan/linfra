#!/usr/bin/env -S deno run --allow-all

import { parseArgs } from "jsr:@std/cli/parse-args";
import { parseInfrastructure } from "./parser.ts";
import { Deployer } from "./deployer.ts";

const LOGO = `
╦  ╦╔╗╔╔═╗╦═╗╔═╗
║  ║║║║╠╣ ╠╦╝╠═╣
╩═╝╩╝╚╝╚  ╩╚═╩ ╩
Infrastructure as Code CLI
`;

async function loadInfrastructure(path: string) {
  try {
    const content = await Deno.readTextFile(path);
    return parseInfrastructure(content);
  } catch (error) {
    console.error(`Failed to load infrastructure file: ${(error as Error).message}`);
    Deno.exit(1);
  }
}

async function up(infraPath: string) {
  console.log(LOGO);
  console.log(`Loading infrastructure from: ${infraPath}\n`);

  const infrastructure = await loadInfrastructure(infraPath);

  console.log(`Found ${infrastructure.servers.length} server(s)\n`);

  for (const server of infrastructure.servers) {
    console.log(`\n${"=".repeat(80)}`);
    console.log(`🖥️  Server: ${server.address}`);
    console.log(`${"=".repeat(80)}`);

    const deployer = new Deployer(server);

    console.log(`\nProjects to deploy: ${server.projects.length}`);

    const success = await deployer.deployAll(server.projects);

    if (!success) {
      console.error(`\n❌ Deployment failed for server: ${server.address}`);
      Deno.exit(1);
    }

    console.log(`\n✅ Successfully deployed to ${server.address}`);
  }

  console.log(`\n${"=".repeat(80)}`);
  console.log(`🎉 All deployments completed successfully!`);
  console.log(`${"=".repeat(80)}\n`);
}

async function main() {
  const args = parseArgs(Deno.args, {
    string: ["file"],
    default: {
      file: "../infrastructure.xml",
    },
  });

  const command = args._[0];

  if (command === "up") {
    await up(args.file as string);
  } else {
    console.log(LOGO);
    console.log("Usage:");
    console.log("  linfra up [--file <path>]    Deploy infrastructure");
    console.log("");
    console.log("Options:");
    console.log("  --file    Path to infrastructure XML file (default: ../infrastructure.xml)");
    console.log("");
    Deno.exit(command ? 1 : 0);
  }
}

if (import.meta.main) {
  main();
}
