import { lazy, Suspense, type ComponentProps } from 'react'
const Content = lazy(() => import('./DialogContent'))
export function Dialog(props: ComponentProps<typeof Content>) {
  return props.open ? (
    <Suspense fallback={null}>
      <Content {...props} />
    </Suspense>
  ) : null
}
