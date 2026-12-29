
const PESAPAL_BASE_URL =
  process.env.PESAPAL_BASE_URL ||
  "https://cybqa.pesapal.com/pesapalv3";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

type PesapalApiError = {
  error_type?: string | null;
  code?: string | null;
  message?: string | null;
};

type PesapalApiResponse = {
  status?: string;
  error?: PesapalApiError | string | null;
  message?: string;
};

type PesapalAuthResponse = PesapalApiResponse & {
  token?: string;
  expiryDate?: string;
};

export type PesapalSubmitOrderPayload = {
  id: string;
  currency: string;
  amount: number;
  description: string;
  callback_url: string;
  notification_id: string;
  billing_address: {
    email_address: string;
    phone_number?: string;
    country_code?: string;
    first_name?: string;
    last_name?: string;
  };
};

export type PesapalOrderResponse = PesapalApiResponse & {
  order_tracking_id?: string;
  merchant_reference?: string;
  redirect_url?: string;
};

export type PesapalTransactionStatus = PesapalApiResponse & {
  payment_method?: string;
  amount?: number;
  confirmation_code?: string;
  order_tracking_id?: string;
  payment_status_description?: string;
  status_code?: number;
  merchant_reference?: string;
  currency?: string;
  description?: string;
  payment_account?: string | null;
  created_date?: string;
};

export type PesapalIpnRegistrationResponse =
  PesapalApiResponse & {
    url?: string;
    created_date?: string;
    ipn_id?: string;
  };

function getPesapalErrorMessage(
  result: PesapalApiResponse
): string | null {
  const error = result.error;

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (error && typeof error === "object") {
    if (error.message?.trim()) {
      return error.message;
    }

    if (error.code?.trim()) {
      return `Pesapal error: ${error.code}`;
    }

    if (error.error_type?.trim()) {
      return `Pesapal error: ${error.error_type}`;
    }
  }

  if (
    result.message &&
    result.message !== "Request processed successfully"
  ) {
    return result.message;
  }

  return null;
}

async function readPesapalResponse<T>(
  response: Response
): Promise<T> {
  let result: unknown;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      `Pesapal returned an invalid JSON response (HTTP ${response.status}).`
    );
  }

  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    throw new Error("Pesapal returned an unexpected response.");
  }

  return result as T;
}

function assertPesapalSuccess(
  response: Response,
  result: PesapalApiResponse,
  fallbackMessage: string
): void {
  const errorMessage = getPesapalErrorMessage(result);

  if (!response.ok || result.status !== "200" || errorMessage) {
    throw new Error(
      errorMessage ||
        result.message ||
        `${fallbackMessage} (HTTP ${response.status}, API status ${result.status ?? "missing"}).`
    );
  }
}

export async function getPesapalAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  const consumerKey = process.env.PESAPAL_CONSUMER_KEY;
  const consumerSecret = process.env.PESAPAL_CONSUMER_SECRET;

  if (!consumerKey || !consumerSecret) {
    throw new Error("Pesapal credentials are not configured.");
  }

  const response = await fetch(
    `${PESAPAL_BASE_URL}/api/Auth/RequestToken`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        consumer_key: consumerKey,
        consumer_secret: consumerSecret,
      }),
      cache: "no-store",
    }
  );

  const result =
    await readPesapalResponse<PesapalAuthResponse>(response);

  assertPesapalSuccess(
    response,
    result,
    "Pesapal authentication failed"
  );

  if (!result.token) {
    throw new Error("Pesapal did not return an access token.");
  }

  cachedToken = result.token;

  // Refresh before the documented maximum token lifetime.
  tokenExpiresAt = Date.now() + 4 * 60 * 1000;

  return cachedToken;
}

export async function pesapalRequest<T extends PesapalApiResponse>(
  endpoint: string,
  body: object
): Promise<T> {
  const token = await getPesapalAccessToken();

  const response = await fetch(
    `${PESAPAL_BASE_URL}${endpoint}`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    }
  );

  const result = await readPesapalResponse<T>(response);

  assertPesapalSuccess(
    response,
    result,
    "Pesapal API request failed"
  );

  return result;
}

/**
 * Register the public HTTPS IPN endpoint with Pesapal.
 */
export async function registerPesapalIpn(
  callbackUrl: string
): Promise<PesapalIpnRegistrationResponse> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(callbackUrl);
  } catch {
    throw new Error("Invalid Pesapal IPN callback URL.");
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error(
      "Pesapal IPN callback URL must use HTTPS."
    );
  }

  const result =
    await pesapalRequest<PesapalIpnRegistrationResponse>(
      "/api/URLSetup/RegisterIPN",
      {
        url: parsedUrl.toString(),
        ipn_notification_type: "GET",
      }
    );

  if (!result.ipn_id) {
    throw new Error(
      "Pesapal did not return an IPN registration ID."
    );
  }

  return result;
}

export async function submitPesapalOrder(
  payload: PesapalSubmitOrderPayload
): Promise<PesapalOrderResponse> {
  if (!payload.notification_id) {
    throw new Error(
      "Pesapal IPN notification ID is not configured."
    );
  }

  if (
    !Number.isFinite(payload.amount) ||
    payload.amount <= 0
  ) {
    throw new Error("Invalid Pesapal payment amount.");
  }

  if (!payload.currency || !/^[A-Z]{3}$/.test(payload.currency)) {
    throw new Error("Invalid Pesapal currency.");
  }

  const result = await pesapalRequest<PesapalOrderResponse>(
    "/api/Transactions/SubmitOrderRequest",
    payload
  );

  if (!result.order_tracking_id || !result.redirect_url) {
    throw new Error(
      "Pesapal did not return a valid payment order."
    );
  }

  return result;
}

export async function getPesapalTransactionStatus(
  orderTrackingId: string
): Promise<PesapalTransactionStatus> {
  if (!orderTrackingId?.trim()) {
    throw new Error(
      "Pesapal order tracking ID is required."
    );
  }

  const token = await getPesapalAccessToken();

  const url = new URL(
    `${PESAPAL_BASE_URL}/api/Transactions/GetTransactionStatus`
  );

  url.searchParams.set(
    "orderTrackingId",
    orderTrackingId.trim()
  );

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  const result =
    await readPesapalResponse<PesapalTransactionStatus>(
      response
    );

  // Pesapal reports API failures in the JSON body, often
  // even when the HTTP response itself is 200.
  if (!response.ok) {
    throw new Error(
      getPesapalErrorMessage(result) ||
        result.message ||
        `Pesapal status request failed (HTTP ${response.status}).`
    );
  }

  // A successful status lookup may return an empty/null
  // error field or an error object with no meaningful values.
  if (result.status === "200") {
    const meaningfulError = getPesapalErrorMessage(result);

    if (
      meaningfulError &&
      meaningfulError !== "Request processed successfully"
    ) {
      throw new Error(meaningfulError);
    }

    return result;
  }

  // This is a legitimate pending transaction, not a
  // completed payment and not a reason to mark it paid.
  const error = result.error;
  const errorCode =
    error && typeof error === "object"
      ? error.code
      : undefined;

  if (
    result.status === "500" &&
    errorCode === "payment_details_not_found" &&
    result.status_code === 0
  ) {
    return result;
  }

  throw new Error(
    getPesapalErrorMessage(result) ||
      result.message ||
      `Pesapal transaction status request failed (API status ${result.status ?? "missing"}).`
  );
}
