export interface ProjectFile {
  path: string;
  content: string;
}

export interface Project {
  repository?: string;
  branch?: string;
  folder: string;
  namespace?: string;
  environment: string;
  files: ProjectFile[];
}

export interface Server {
  address: string;
  password?: string;
  projects: Project[];
}

export interface Infrastructure {
  servers: Server[];
}
