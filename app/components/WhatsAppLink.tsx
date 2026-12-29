import type { ReactNode } from 'react'
import { getWhatsAppUrl } from '../lib/whatsapp'

type WhatsAppLinkProps = {
  children: ReactNode
  className: string
  message?: string
}

export default function WhatsAppLink({ children, className, message }: WhatsAppLinkProps) {
  const href = getWhatsAppUrl(message)
  if (!href) return null

  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  )
}
