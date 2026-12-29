const DPO_API_URL = 'https://secure.3gdirectpay.com/API/v6/'

export type DpoConfig = {
  companyToken: string
  serviceType: string
  currency: string
  siteUrl: URL
}

export type DpoTransaction = {
  companyRef: string | null
  approval: string | null
  currency: string | null
  amount: string | null
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function readXmlField(xml: string, field: string): string | null {
  const expression = new RegExp(`<${field}\\b[^>]*>([^<]*)</${field}>`, 'i')
  const match = xml.match(expression)
  if (!match) return null

  return match[1]
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
    .trim()
}

export function getDpoConfig(): DpoConfig {
  const companyToken = process.env.DPO_COMPANY_TOKEN?.trim()
  const serviceType = process.env.DPO_SERVICE_TYPE?.trim()
  const currency = process.env.DPO_PAYMENT_CURRENCY?.trim().toUpperCase()
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()

  if (!companyToken || !serviceType || !currency || !configuredSiteUrl) {
    throw new Error('DPO payment configuration is missing.')
  }
  if (!/^\d+$/.test(serviceType) || !/^[A-Z]{3}$/.test(currency)) {
    throw new Error('DPO payment configuration is invalid.')
  }

  let siteUrl: URL
  try {
    siteUrl = new URL(configuredSiteUrl)
  } catch {
    throw new Error('DPO payment configuration is invalid.')
  }
  if (siteUrl.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
    throw new Error('DPO payment configuration is invalid.')
  }

  return { companyToken, serviceType, currency, siteUrl }
}

async function postDpoXml(xml: string): Promise<string> {
  const response = await fetch(DPO_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    body: xml,
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`DPO request failed with HTTP ${response.status}.`)
  }

  return response.text()
}

export async function createDpoToken(input: {
  config: DpoConfig
  bookingId: string
  amount: number
  customerName: string
  customerEmail: string
  customerPhone: string
  listingTitle: string
  startDate: string
}): Promise<string> {
  const [firstName, ...lastNameParts] = input.customerName.trim().split(/\s+/)
  const lastName = lastNameParts.join(' ')
  const callbackUrl = new URL('/api/checkout/callback', input.config.siteUrl)
  callbackUrl.searchParams.set('booking_id', input.bookingId)
  const serviceDate = `${input.startDate.replaceAll('-', '/')} 00:00`
  const serviceDescription = `Booking: ${input.listingTitle}`.slice(0, 100)

  const xml = `<API3G>
  <CompanyToken>${escapeXml(input.config.companyToken)}</CompanyToken>
  <Request>createToken</Request>
  <Transaction>
    <PaymentAmount>${input.amount.toFixed(2)}</PaymentAmount>
    <PaymentCurrency>${input.config.currency}</PaymentCurrency>
    <CompanyRef>${escapeXml(input.bookingId)}</CompanyRef>
    <RedirectURL>${escapeXml(callbackUrl.toString())}</RedirectURL>
    <BackURL>${escapeXml(callbackUrl.toString())}</BackURL>
    <CompanyRefUnique>0</CompanyRefUnique>
    <PTL>10</PTL>
    <customerFirstName>${escapeXml(firstName || input.customerName)}</customerFirstName>
    <customerLastName>${escapeXml(lastName)}</customerLastName>
    <customerEmail>${escapeXml(input.customerEmail)}</customerEmail>
    <customerPhone>${escapeXml(input.customerPhone)}</customerPhone>
  </Transaction>
  <Services>
    <Service>
      <ServiceType>${input.config.serviceType}</ServiceType>
      <ServiceDescription>${escapeXml(serviceDescription)}</ServiceDescription>
      <ServiceDate>${escapeXml(serviceDate)}</ServiceDate>
    </Service>
  </Services>
</API3G>`

  const responseXml = await postDpoXml(xml)
  const result = readXmlField(responseXml, 'Result')
  const token = readXmlField(responseXml, 'TransToken')
  if (result !== '000' || !token) {
    const explanation = readXmlField(responseXml, 'ResultExplanation')
    throw new Error(`DPO could not create a payment session${explanation ? `: ${explanation}` : '.'}`)
  }
  return token
}

export async function verifyDpoToken(config: DpoConfig, transactionToken: string): Promise<DpoTransaction | null> {
  const xml = `<API3G>
  <CompanyToken>${escapeXml(config.companyToken)}</CompanyToken>
  <Request>verifyToken</Request>
  <TransactionToken>${escapeXml(transactionToken)}</TransactionToken>
</API3G>`
  const responseXml = await postDpoXml(xml)

  if (readXmlField(responseXml, 'Result') !== '000') return null
  return {
    companyRef: readXmlField(responseXml, 'CompanyRef'),
    approval: readXmlField(responseXml, 'TransactionApproval'),
    currency: readXmlField(responseXml, 'TransactionCurrency'),
    amount: readXmlField(responseXml, 'TransactionAmount'),
  }
}

export function dpoPaymentUrl(transactionToken: string): string {
  const url = new URL('https://secure.3gdirectpay.com/payv2.php')
  url.searchParams.set('ID', transactionToken)
  return url.toString()
}
