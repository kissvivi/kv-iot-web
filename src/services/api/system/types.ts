export interface SystemUser {
  id: number
  userName: string
  isAdmin: boolean
  roleIds?: number[]
  roles?: string[]
  createdAt?: string
  updatedAt?: string
}

export interface UserInput {
  userName: string
  password: string
  isAdmin: boolean
  roleIds?: number[]
}

export interface Role {
  id: number
  name: string
  desc: string
  enable: number
  createdAt?: string
  updatedAt?: string
}

export interface RoleInput {
  name: string
  desc: string
  enable: number
}

export interface Module {
  id: number
  name: string
  uri: string
  code: string
  parent_id: number
  parent_code: number
  enable: number
  createdAt?: string
  updatedAt?: string
}

export interface ModuleInput {
  name: string
  uri: string
  code: string
  parent_id?: number
  parent_code?: number
  enable?: number
}

export interface Permission {
  id: number
  role_id: number
  module_id: number
  code: string
  createdAt?: string
  updatedAt?: string
}

export interface PermissionInput {
  role_id: number
  module_id: number
  code?: string
}
