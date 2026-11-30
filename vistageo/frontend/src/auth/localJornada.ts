import type { SessionUser } from '../types/api'

const localJornadaRoles = new Set([
  'ADMINISTRADOR',
  'GERENCIA',
  'GERENTE',
  'JEFE COMERCIAL',
  'TECNICO',
  'CAJERO',
  'CALL CENTER',
])

export function canUseLocalJornada(user: SessionUser | null): boolean {
  return !!user && !user.must_change_password && localJornadaRoles.has(user.role_name)
}
