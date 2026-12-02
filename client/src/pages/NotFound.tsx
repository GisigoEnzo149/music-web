import { Link } from 'react-router-dom'
import { Button } from '../components/ui'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-28 text-center sm:px-6">
      <p className="font-mono text-sm uppercase tracking-[0.3em] text-accent">404</p>
      <h1 className="mt-3 text-4xl font-extrabold">This page does not exist</h1>
      <p className="mt-3 text-muted">The link may be old, or the page may have moved.</p>
      <Link to="/" className="mt-8">
        <Button size="lg">Back to home</Button>
      </Link>
    </div>
  )
}
