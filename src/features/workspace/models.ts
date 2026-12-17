export interface Workspace {
  id: string;
  accountId: string;
  name: string;
  type: string;
  createdAt: string;
  updatedAt: string;
}

export interface Folder {
  id: string;
  workspaceId: string;
  parentFolderId: string | null;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Notebook {
  id: string;
  workspaceId: string;
  folderId: string | null;
  title: string;
  cover: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Section {
  id: string;
  notebookId: string;
  title: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Page {
  id: string;
  notebookId: string;
  sectionId: string | null;
  title: string;
  pageNumber: number;
  documentVersion: number;
  createdAt: string;
  updatedAt: string;
}
