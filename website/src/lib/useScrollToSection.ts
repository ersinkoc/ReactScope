import { useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'

/**
 * Scroll to the element whose id matches the `:section` route param
 * (e.g. /docs/api/plugins) or the location hash (e.g. /docs/getting-started#setup).
 */
export function useScrollToSection() {
  const { section } = useParams()
  const { hash } = useLocation()
  const target = section ?? (hash ? decodeURIComponent(hash.slice(1)) : undefined)

  useEffect(() => {
    if (target) {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [target])
}
