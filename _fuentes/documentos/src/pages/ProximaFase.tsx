import { Clock3, Combine, Files } from 'lucide-react'
import { Badge, Card, LinkButton, PageHeader } from '../components/ui'

const INFO = {
  multiple: {
    title: 'Generación múltiple',
    phase: 'Fase 5',
    icon: <Files size={22} />,
    text: 'Elegirás dos o más plantillas y escribirás los datos una sola vez (nombre, identificación, fecha, dirección…). El sistema los pone en todos los documentos y solo pregunta aparte lo que no se comparte.',
    points: [
      'Correspondencia de campos: «Nombre completo» y «Nombres y apellidos» pueden ser el mismo dato.',
      'Revisar cada documento antes de descargar.',
      'Descargar todos juntos.',
    ],
    now: { to: '/generar', label: 'Mientras tanto: generar un documento' },
  },
  combinar: {
    title: 'Combinar documentos',
    phase: 'Fase 7',
    icon: <Combine size={22} />,
    text: 'Unirás varios documentos generados en un solo PDF y podrás poner dos formatos de media carta en una hoja carta, uno encima del otro, respetando márgenes y proporciones.',
    points: ['Ordenar las páginas.', 'Elegir: páginas seguidas o dos formatos en una misma hoja.', 'Ver el resultado antes de descargar.'],
    now: { to: '/historial', label: 'Ver documentos generados' },
  },
}

export default function ProximaFase({ which }: { which: keyof typeof INFO }) {
  const i = INFO[which]
  return (
    <div className="animate-fade">
      <PageHeader title={i.title} />
      <Card className="max-w-2xl p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700">{i.icon}</div>
          <Badge tone="amber">
            <Clock3 size={12} /> Llega en la {i.phase}
          </Badge>
        </div>
        <p className="text-[15px] text-slate-700">{i.text}</p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-600">
          {i.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <div className="mt-6">
          <LinkButton to={i.now.to}>{i.now.label}</LinkButton>
        </div>
      </Card>
    </div>
  )
}
