import type { RegistrationAnswer, VerifiedPasskey } from '../domain/addPasskey'
import type { PasskeyCeremony, RegistrationRequest } from '../domain/passkeyPorts'
import type { RelyingParty } from '../domain/passkeys'
import { newCredentialId } from './passkeyFixtures'

/*
 * A scripted double of the passkey ceremony port for the use-case tests (#1891). The ceremony is
 * the WebAuthn library, not a store, so it has no contract suite: the library's own tests on a
 * software authenticator (`data/webauthn.*.test.ts`) are its proof, and the use cases' tests
 * against Payload run it for real. This double makes options with a fresh challenge each time and
 * verifies an answer only when it was made for the challenge it is checked against, at the
 * relying party it was made for, so a test can't pass by checking the wrong challenge.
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

/** The passkey the double verifies for an answer, as the library would describe it. */
const verifiedFrom = ({ id, response }: RegistrationAnswer): VerifiedPasskey => ({
  credentialId: id,
  publicKey: `public-key-of-${id}`,
  counter: 0,
  transports: response.transports ?? [],
  deviceType: 'multiDevice',
  backedUp: true,
})

export function scriptedPasskeyCeremony(): ScriptedPasskeyCeremony {
  const requests: RegistrationRequest[] = []
  const checks: ScriptedPasskeyCeremony['checks'] = []
  let made = 0

  return {
    requests,
    checks,

    async makeRegistrationOptions(request) {
      requests.push(request)
      const challenge = `challenge-${++made}`
      const { relyingParty, userName, userHandle, existing } = request
      const options = {
        challenge,
        rp: { name: 'Sprecher East', id: relyingParty.id },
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
      const data = decode(answer.response.clientDataJSON)
      const matches = data?.challenge === challenge && data.origin === relyingParty.origin
      return matches ? verifiedFrom(answer) : null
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
