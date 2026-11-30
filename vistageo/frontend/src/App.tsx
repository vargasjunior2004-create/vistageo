import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { canUseLocalJornada } from './auth/localJornada'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { Layout } from './components/Layout'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { ContractsPage } from './pages/ContractsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { LocationsPage } from './pages/LocationsPage'
import { RolesPage } from './pages/RolesPage'
import { SourcesPage } from './pages/SourcesPage'
import { UsersPage } from './pages/UsersPage'
import { FieldLocationPage } from './pages/FieldLocationPage'
import { LocationSearchPage } from './pages/LocationSearchPage'
import { JornadaPage } from './pages/JornadaPage'
import { UpdateReasonsPage } from './pages/UpdateReasonsPage'

function LocalJornada({ mode }: { mode: 'camera' | 'gallery' }) {
  const { user } = useAuth()

  if (!user) return <Navigate to="/login" replace />
  if (user.must_change_password) return <Navigate to="/cambiar-contrasena" replace />
  if (!canUseLocalJornada(user)) return <Navigate to="/" replace />

  return <Layout local><JornadaPage mode={mode} userId={user.id} /></Layout>
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/jornada/camara" element={<ProtectedRoute><LocalJornada mode="camera" /></ProtectedRoute>} />
          <Route path="/jornada/fotos" element={<ProtectedRoute><LocalJornada mode="gallery" /></ProtectedRoute>} />
          <Route
            path="/cambiar-contrasena"
            element={
              <ProtectedRoute>
                <Layout>
                  <ChangePasswordPage />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <Layout>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/usuarios" element={<UsersPage />} />
                    <Route path="/roles" element={<RolesPage />} />
                    <Route path="/contratos" element={<ContractsPage />} />
                    <Route path="/ubicaciones" element={<LocationsPage />} />
                    <Route path="/registrar-ubicacion" element={<FieldLocationPage />} />
                    <Route path="/consultar-ubicacion" element={<LocationSearchPage />} />
                    <Route path="/procedencia" element={<SourcesPage />} />
                    <Route path="/motivos-actualizacion" element={<UpdateReasonsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Layout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
