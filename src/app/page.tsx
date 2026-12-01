import { Suspense } from 'react'
import MilitarySecretary from '@/components/military-secretary'

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="route-fallback">군 비서를 준비하고 있어요...</div>
      }
    >
      <MilitarySecretary initialSection="dashboard" />
    </Suspense>
  )
}
