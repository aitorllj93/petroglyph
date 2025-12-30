export interface Canvas {
  id: string;
  name: string;
  path: string;
  rawContent: string;
  createdAt: Date;
  modifiedAt: Date;
  nodes: Node[];
  edges: Edge[];
  metadata: {
    version: string;
    frontmatter: Record<string, unknown>;
  }
}

export type NodeType = 'group' | 'text' | 'file';

export interface BaseNode {
  id: string;
  type: NodeType;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GroupNode extends BaseNode {
  type: 'group';
  label: string;
}

export interface TextNode extends BaseNode {
  type: 'text';
  text: string;
  styleAttributes?: Record<string, unknown>;
  color?: string;
}

export interface FileNode extends BaseNode {
  type: 'file';
  file: string;
}

export type Node = GroupNode | TextNode | FileNode;

export type NodeSide = 'top' | 'bottom' | 'left' | 'right';

export interface Edge {
  id: string;
  fromNode: string;
  fromSide: NodeSide;
  toNode: string;
  toSide: NodeSide;
  styleAttributes?: Record<string, unknown>;
  toFloating?: boolean;
  color?: string;
}
