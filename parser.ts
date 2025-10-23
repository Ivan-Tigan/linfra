import { Infrastructure, Server, Project, ProjectFile } from "./types.ts";

export function parseInfrastructure(xmlContent: string): Infrastructure {
  const servers: Server[] = [];

  // Extract all <server> elements
  const serverRegex = /<server\s+([^>]+)>([\s\S]*?)<\/server>/g;
  let serverMatch;

  while ((serverMatch = serverRegex.exec(xmlContent)) !== null) {
    const serverAttrs = serverMatch[1];
    const serverContent = serverMatch[2];

    // Extract address and password from attributes
    const addressMatch = serverAttrs.match(/address="([^"]+)"/);
    const passwordMatch = serverAttrs.match(/password="([^"]+)"/);

    if (!addressMatch) {
      throw new Error("Server must have an address attribute");
    }

    const address = addressMatch[1];
    const password = passwordMatch ? passwordMatch[1] : undefined;

    // Extract projects
    const projects: Project[] = [];
    const projectRegex = /<project\s+([\s\S]*?)(?:\/>|>([\s\S]*?)<\/project>)/g;
    let projectMatch;

    while ((projectMatch = projectRegex.exec(serverContent)) !== null) {
      const projectAttrs = projectMatch[1];
      const projectContent = projectMatch[2] || "";

      const repositoryMatch = projectAttrs.match(/repository="([^"]+)"/);
      const branchMatch = projectAttrs.match(/branch="([^"]+)"/);
      const folderMatch = projectAttrs.match(/folder="([^"]+)"/);
      const namespaceMatch = projectAttrs.match(/namespace="([^"]+)"/);

      if (!folderMatch) {
        throw new Error("Project must have a folder attribute");
      }

      // Extract environment variables (text content not in <file> tags)
      let environment = projectContent;

      // Extract files
      const files: ProjectFile[] = [];
      const fileRegex = /<file\s+path="([^"]+)">([\s\S]*?)<\/file>/g;
      let fileMatch;

      while ((fileMatch = fileRegex.exec(projectContent)) !== null) {
        files.push({
          path: fileMatch[1],
          content: fileMatch[2].trim(),
        });
        // Remove file content from environment
        environment = environment.replace(fileMatch[0], "");
      }

      // Default branch to "main" if repository is specified but branch is not
      const repository = repositoryMatch ? repositoryMatch[1] : undefined;
      const branch = branchMatch ? branchMatch[1] : (repository ? "main" : undefined);
      const namespace = namespaceMatch ? namespaceMatch[1] : undefined;

      projects.push({
        repository,
        branch,
        folder: folderMatch[1],
        namespace,
        environment: environment.trim(),
        files,
      });
    }

    servers.push({
      address,
      password,
      projects,
    });
  }

  return { servers };
}
