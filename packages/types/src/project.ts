export interface Project {
  id: string;
  campaign: string;
  description?: string;
  author?: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectInsert
  extends Omit<Project, "id" | "created_at" | "updated_at"> {}
