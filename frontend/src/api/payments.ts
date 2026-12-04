import { request } from './client'

export interface EsewaFormFields {
  amount: string
  tax_amount: string
  total_amount: string
  transaction_uuid: string
  product_code: string
  product_service_charge: string
  product_delivery_charge: string
  success_url: string
  failure_url: string
  signed_field_names: string
  signature: string
  payment_url: string
}

export interface InitiateEsewaResponse {
  payment_id: number
  form: EsewaFormFields
}

export interface PaymentStatusResult {
  payment_id: number
  order_id: number
  amount: number
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | string
  method: 'ESEWA' | 'COD' | string
  transaction_uuid: string
  transaction_code?: string
  paid_at?: string
  created_at: string
}

export async function initiateEsewaPayment(orderId: number): Promise<InitiateEsewaResponse> {
  return request<InitiateEsewaResponse>('/payments/esewa/initiate', {
    method: 'POST',
    body: JSON.stringify({ order_id: orderId }),
  })
}

export async function verifyEsewaPayment(data: string): Promise<PaymentStatusResult> {
  return request<PaymentStatusResult>('/payments/esewa/verify', {
    method: 'POST',
    body: JSON.stringify({ data }),
  })
}

export async function selectCashOnDelivery(orderId: number): Promise<PaymentStatusResult> {
  return request<PaymentStatusResult>('/payments/cod', {
    method: 'POST',
    body: JSON.stringify({ order_id: orderId }),
  })
}

export async function getPaymentStatus(orderId: number): Promise<PaymentStatusResult> {
  return request<PaymentStatusResult>(`/payments/orders/${orderId}`)
}

/**
 * Dynamically creates and submits a hidden HTML form to eSewa's v2 ePay gateway.
 */
export function submitEsewaForm(fields: EsewaFormFields): void {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = fields.payment_url

  const formParams: Record<string, string> = {
    amount: fields.amount,
    tax_amount: fields.tax_amount,
    total_amount: fields.total_amount,
    transaction_uuid: fields.transaction_uuid,
    product_code: fields.product_code,
    product_service_charge: fields.product_service_charge,
    product_delivery_charge: fields.product_delivery_charge,
    success_url: fields.success_url,
    failure_url: fields.failure_url,
    signed_field_names: fields.signed_field_names,
    signature: fields.signature,
  }

  Object.entries(formParams).forEach(([key, value]) => {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = key
    input.value = value
    form.appendChild(input)
  })

  document.body.appendChild(form)
  form.submit()
}
