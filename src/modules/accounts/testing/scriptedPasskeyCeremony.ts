import { SITE_NAME } from '@/platform/seo/siteName'

import type { RegistrationAnswer, VerifiedPasskey } from '../domain/addPasskey'
import type { PasskeyCeremony, RegistrationRequest } from '../domain/passkeyPorts'
import type { RelyingParty } from '../domain/passkeys'
import type { AuthenticationAnswer } from '../domain/signInWithPasskey'
import { newChallenge, newCredentialId, verifiedPasskey } from './passkeyFixtures'

/*
 * A scripted double of the passkey ceremony port for the use-case tests (#1891, #1893). The
 * ceremony is the WebAuthn library, not a store, so it has no contract suite: the library's own
 * tests on a software authenticator (`data/webauthn.*.test.ts`) are its proof, and the use cases'
 * tests against Payload run it for real. This double makes options with a fresh challenge each
 * time and verifies an answer only when it was made for the challenge it is checked against, at
 * the relying party it was made for, so a test can't pass by checking the wrong challenge. A
 * sign-in answer must also name the stored credential and, as the library asks, carry a counter
 * above the stored one unless both are zero.
 */

export type ScriptedPasskeyCeremony = PasskeyCeremony & {
  /** What each options request asked for, oldest first. */
  readonly requests: RegistrationRequest[]
  /** The challenges and relying parties each answer was checked against, oldest first. */
  readonly checks: Array<{ challenge: string; relyingParty: RelyingParty }>
  /**
   * An answer a browser would send to `challenge` at `relyingParty`, for a new credential unless
   * `credentialId` names one: the double verifies it against that challenge and relying party
   * only.
   */
  answerTo(challenge: string, relyingParty: RelyingParty, credentialId?: string): RegistrationAnswer
  /** The relying party each sign-in options request was for, oldest first. */
  readonly signInRequests: RelyingParty[]
  /**
   * A browser's sign-in answer to `challenge` at `relyingParty`, made with the passkey
   * `credentialId`, naming `userHandle` (none when left out) and reporting `counter`.
   */
  signInAnswer(
    challenge: string,
    relyingParty: RelyingParty,
    passkey: { credentialId: string; userHandle?: string; counter: number },
  ): AuthenticationAnswer
}

/** What the double's answers carry in their client data: the challenge and the origin. */
type ClientData = { challenge: string; origin: string }

const encode = (data: ClientData) => Buffer.from(JSON.stringify(data)).toString('base64url')

function decode(clientDataJSON: string): ClientData | null {
  try {
    return JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8')) as ClientData
  } catch {
    return null
  }
}

/** The passkey the double verifies for an answer: the fixture's, with the answer's transports. */
const verifiedFrom = ({ id, response }: RegistrationAnswer): VerifiedPasskey =>
  verifiedPasskey(id, { transports: response.transports ?? [] })

/** Whether the client data was made for this challenge at this relying party's origin. */
function madeFor(clientDataJSON: string, challenge: string, relyingParty: RelyingParty): boolean {
  const data = decode(clientDataJSON)
  return data?.challenge === challenge && data.origin === relyingParty.origin
}

/** The counter a sign-in answer reports, carried in its authenticator data. */
const counterOf = ({ response }: AuthenticationAnswer) =>
  Number(Buffer.from(response.authenticatorData, 'base64url').toString('utf8'))

export function scriptedPasskeyCeremony(): ScriptedPasskeyCeremony {
  const requests: RegistrationRequest[] = []
  const checks: ScriptedPasskeyCeremony['checks'] = []
  const signInRequests: RelyingParty[] = []

  return {
    requests,
    checks,
    signInRequests,

    async makeRegistrationOptions(request) {
      requests.push(request)
      const challenge = newChallenge()
      const { relyingParty, userName, userHandle, existing } = request
      const options = {
        challenge,
        rp: { name: SITE_NAME, id: relyingParty.id },
        user: { id: userHandle, name: userName, displayName: userName },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        excludeCredentials: existing.map(({ credentialId: id, transports }) => ({
          id,
          type: 'public-key',
          transports,
        })),
      }
      return { options, challenge }
    },

    async verifyNewPasskey({ answer, challenge, relyingParty }) {
      checks.push({ challenge, relyingParty })
      return madeFor(answer.response.clientDataJSON, challenge, relyingParty)
        ? verifiedFrom(answer)
        : null
    },

    async makeAuthenticationOptions({ relyingParty }) {
      signInRequests.push(relyingParty)
      const challenge = newChallenge()
      return {
        options: { challenge, rpId: relyingParty.id, userVerification: 'required' },
        challenge,
      }
    },

    async verifyPasskeyAnswer({ answer, challenge, relyingParty, credential }) {
      checks.push({ challenge, relyingParty })
      if (!madeFor(answer.response.clientDataJSON, challenge, relyingParty)) return null
      if (answer.id !== credential.credentialId || answer.rawId !== credential.credentialId) {
        return null
      }
      const newCounter = counterOf(answer)
      const stale = (newCounter > 0 || credential.counter > 0) && newCounter <= credential.counter
      return stale ? null : { credentialId: credential.credentialId, newCounter }
    },

    signInAnswer(challenge, relyingParty, { credentialId, userHandle, counter }) {
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: encode({ challenge, origin: relyingParty.origin }),
          authenticatorData: Buffer.from(String(counter)).toString('base64url'),
          signature: `signature-by-${credentialId}`,
          userHandle,
        },
      }
    },

    answerTo(challenge, relyingParty, credentialId = newCredentialId()) {
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: encode({ challenge, origin: relyingParty.origin }),
          attestationObject: 'attestation',
          transports: ['internal'],
        },
      }
    },
  }
}
