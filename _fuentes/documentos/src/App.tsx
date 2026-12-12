import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Biblioteca from './pages/Biblioteca'
import Configuracion from './pages/Configuracion'
import Disenador from './pages/Disenador'
import EditorPlantilla from './pages/EditorPlantilla'
import Generar from './pages/Generar'
import GenerarPlantilla from './pages/GenerarPlantilla'
import Historial from './pages/Historial'
import Inicio from './pages/Inicio'
import ProximaFase from './pages/ProximaFase'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/generar" element={<Generar />} />
        <Route path="/generar/:id" element={<GenerarPlantilla />} />
        <Route path="/multiple" element={<ProximaFase which="multiple" />} />
        <Route path="/disenador" element={<Disenador />} />
        <Route path="/disenador/:id" element={<EditorPlantilla />} />
        <Route path="/biblioteca" element={<Biblioteca />} />
        <Route path="/combinar" element={<ProximaFase which="combinar" />} />
        <Route path="/historial" element={<Historial />} />
        <Route path="/configuracion" element={<Configuracion />} />
        <Route path="*" element={<Inicio />} />
      </Routes>
    </Layout>
  )
}
