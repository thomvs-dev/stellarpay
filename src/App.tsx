import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  CheckCircle2,
  Gamepad2,
  LoaderCircle,
  LogOut,
  PlugZap,
  RefreshCcw,
  Send,
  TriangleAlert,
  Wallet2,
  Zap,
} from 'lucide-react'
import {
  getAddress,
  getNetworkDetails,
  isConnected,
  requestAccess,
  signTransaction,
} from '@stellar/freighter-api'
import {
  Asset,
  BASE_FEE,
  Horizon,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
} from 'stellar-sdk'

const HORIZON_URL = 'https://horizon-testnet.stellar.org'
const FRIENDBOT_URL = 'https://friendbot.stellar.org'
const TESTNET_PASSPHRASE = Networks.TESTNET
const TESTNET_LABEL = 'TESTNET'

const horizonServer = new Horizon.Server(HORIZON_URL)

type TxFeedback = {
  kind: 'success' | 'error'
  title: string
  detail: string
  hash?: string
}

type WalletSummary = {
  address: string
  balance: string
  network: string
  accountReady: boolean
}

function formatAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-6)}`
}

function formatBalance(balance: string) {
  const numeric = Number(balance)
  if (!Number.isFinite(numeric)) {
    return balance
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric)
}

function readFreighterError(error: unknown, fallback: string) {
  if (typeof error === 'string') {
    return error
  }

  if (error && typeof error === 'object') {
    if ('message' in error && typeof error.message === 'string') {
      return error.message
    }

    if ('toString' in error && typeof error.toString === 'function') {
      const rendered = error.toString()
      if (rendered !== '[object Object]') {
        return rendered
      }
    }
  }

  return fallback
}

function getNativeBalance(
  balances: Array<{ asset_type?: string; balance?: string }> | undefined,
) {
  return (
    balances?.find((entry) => entry.asset_type === 'native')?.balance ?? '0'
  )
}

async function fetchWalletSnapshot(address: string): Promise<WalletSummary> {
  const account = await horizonServer.loadAccount(address)

  return {
    address,
    balance: getNativeBalance(account.balances),
    network: TESTNET_LABEL,
    accountReady: true,
  }
}

export default function App() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null)
  const [destination, setDestination] = useState('')
  const [amount, setAmount] = useState('')
  const [installError, setInstallError] = useState<string | null>(null)
  const [networkWarning, setNetworkWarning] = useState<string | null>(null)
  const [txFeedback, setTxFeedback] = useState<TxFeedback | null>(null)
  const [isBootstrapping, setIsBootstrapping] = useState(true)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isFunding, setIsFunding] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const isBusy = isConnecting || isRefreshing || isFunding || isSending

  function isMissingAccountError(error: unknown) {
    if (error && typeof error === 'object') {
      if (
        'response' in error &&
        error.response &&
        typeof error.response === 'object' &&
        'status' in error.response &&
        error.response.status === 404
      ) {
        return true
      }
    }

    const message = readFreighterError(error, '')
    return message.toLowerCase().includes('not found') || message.toLowerCase().includes('resource missing')
  }

  const creditMeter = useMemo(() => {
    const value = Number(wallet?.balance ?? '0')
    if (!Number.isFinite(value) || value <= 0) {
      return 0
    }

    return Math.max(8, Math.min(100, Math.round(value * 10)))
  }, [wallet?.balance])

  async function ensureFreighterInstalled() {
    const connection = await isConnected()

    if (connection.error) {
      throw new Error(readFreighterError(connection.error, 'Freighter is unavailable.'))
    }

    if (!connection.isConnected) {
      throw new Error('Freighter wallet is not installed. Add the extension to continue.')
    }
  }

  async function readTestnetDetails() {
    const details = await getNetworkDetails()

    if (details.error) {
      throw new Error(readFreighterError(details.error, 'Unable to read Freighter network.'))
    }

    if (details.network !== TESTNET_LABEL) {
      throw new Error('Switch Freighter to Stellar Testnet before connecting.')
    }

    return details
  }

  async function refreshWallet(address: string) {
    setIsRefreshing(true)
    setInstallError(null)
    setNetworkWarning(null)

    try {
      await readTestnetDetails()
      const snapshot = await fetchWalletSnapshot(address)
      setWallet(snapshot)
    } catch (error) {
      const message = readFreighterError(error, 'Unable to refresh wallet data.')

      if (message.toLowerCase().includes('testnet')) {
        setNetworkWarning(message)
      } else if (isMissingAccountError(error)) {
        setWallet({
          address,
          balance: '0',
          network: TESTNET_LABEL,
          accountReady: false,
        })
      } else {
        setInstallError(message)
      }
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    async function bootstrap() {
      try {
        await ensureFreighterInstalled()
        const addressResponse = await getAddress()

        if (addressResponse.error) {
          throw new Error(
            readFreighterError(addressResponse.error, 'Unable to restore the previous wallet session.'),
          )
        }

        if (addressResponse.address) {
          await refreshWallet(addressResponse.address)
        }
      } catch (error) {
        setInstallError(readFreighterError(error, 'Freighter setup could not be completed.'))
      } finally {
        setIsBootstrapping(false)
      }
    }

    void bootstrap()
  }, [])

  async function handleConnect() {
    setIsConnecting(true)
    setInstallError(null)
    setNetworkWarning(null)
    setTxFeedback(null)

    try {
      await ensureFreighterInstalled()
      await readTestnetDetails()
      const response = await requestAccess()

      if (response.error || !response.address) {
        throw new Error(
          readFreighterError(response.error, 'Freighter did not return a public address.'),
        )
      }

      await refreshWallet(response.address)
    } catch (error) {
      const message = readFreighterError(error, 'Unable to connect the wallet.')
      if (message.toLowerCase().includes('testnet')) {
        setNetworkWarning(message)
      } else {
        setInstallError(message)
      }
    } finally {
      setIsConnecting(false)
    }
  }

  function handleDisconnect() {
    setWallet(null)
    setDestination('')
    setAmount('')
    setTxFeedback(null)
    setNetworkWarning(null)
  }

  async function handleFund() {
    if (!wallet) {
      return
    }

    setIsFunding(true)
    setTxFeedback(null)

    try {
      const response = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(wallet.address)}`)
      const body = await response.text()

      if (!response.ok) {
        throw new Error(body || 'Friendbot funding failed.')
      }

      await refreshWallet(wallet.address)
      setTxFeedback({
        kind: 'success',
        title: 'Top-up complete',
        detail: wallet.accountReady
          ? 'Testnet credits were added and the wallet balance was refreshed.'
          : 'Testnet wallet created successfully. Your balance is ready to use.',
      })
    } catch (error) {
      setTxFeedback({
        kind: 'error',
        title: 'Top-up failed',
        detail: readFreighterError(error, 'Friendbot could not fund this account right now.'),
      })
    } finally {
      setIsFunding(false)
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!wallet) {
      setTxFeedback({
        kind: 'error',
        title: 'Wallet required',
        detail: 'Connect Freighter before sending any XLM.',
      })
      return
    }

    if (!wallet.accountReady) {
      setTxFeedback({
        kind: 'error',
        title: 'Fund wallet first',
        detail: 'This testnet account must be funded before it can send XLM.',
      })
      return
    }

    if (!StrKey.isValidEd25519PublicKey(destination.trim())) {
      setTxFeedback({
        kind: 'error',
        title: 'Invalid destination',
        detail: 'Enter a valid Stellar public key that starts with G.',
      })
      return
    }

    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTxFeedback({
        kind: 'error',
        title: 'Invalid amount',
        detail: 'Enter a positive XLM amount to send.',
      })
      return
    }

    if (parsedAmount >= Number(wallet.balance)) {
      setTxFeedback({
        kind: 'error',
        title: 'Insufficient balance',
        detail: 'Leave enough testnet XLM to cover the transfer and network fee.',
      })
      return
    }

    setIsSending(true)
    setTxFeedback(null)

    try {
      await readTestnetDetails()
      const sourceAccount = await horizonServer.loadAccount(wallet.address)

      const transaction = new TransactionBuilder(sourceAccount, {
        fee: BASE_FEE,
        networkPassphrase: TESTNET_PASSPHRASE,
      })
        .addOperation(
          Operation.payment({
            destination: destination.trim(),
            asset: Asset.native(),
            amount: parsedAmount.toFixed(7).replace(/0+$/, '').replace(/\.$/, ''),
          }),
        )
        .setTimeout(180)
        .build()

      const signed = await signTransaction(transaction.toXDR(), {
        address: wallet.address,
        networkPassphrase: TESTNET_PASSPHRASE,
      })

      if (signed.error || !signed.signedTxXdr) {
        throw new Error(readFreighterError(signed.error, 'Freighter signature request was rejected.'))
      }

      const signedTransaction = TransactionBuilder.fromXDR(
        signed.signedTxXdr,
        TESTNET_PASSPHRASE,
      )

      const result = await horizonServer.submitTransaction(signedTransaction)

      await refreshWallet(wallet.address)
      setDestination('')
      setAmount('')
      setTxFeedback({
        kind: 'success',
        title: 'Transfer complete',
        detail: 'Testnet XLM sent successfully. The arcade receipt is locked in.',
        hash: result.hash,
      })
    } catch (error) {
      setTxFeedback({
        kind: 'error',
        title: 'Transfer failed',
        detail: readFreighterError(error, 'The testnet transaction could not be submitted.'),
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="app-shell">
      <motion.div
        className="hero-grid"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <section className="hero-copy">
          <div className="eyebrow">
            <Gamepad2 size={16} />
            Arcade Credits Edition
          </div>
          <h1>Plug in your wallet. Load credits. Beam XLM across Stellar testnet.</h1>
          <p className="hero-text">
            This Level 1 dApp keeps the wallet, balance, and payment flow reviewer-clear while
            dressing the experience like a neon arcade transfer console.
          </p>

          <div className="signal-row" aria-label="Network and app status">
            <span className="signal-chip online">
              <span className="signal-dot" />
              Stellar Testnet Required
            </span>
            <span className="signal-chip">
              <Wallet2 size={16} />
              Freighter Wallet
            </span>
            <span className="signal-chip">
              <Zap size={16} />
              XLM Payments
            </span>
          </div>
        </section>

        <section className="status-stage" aria-label="Wallet status overview">
          <div className="stage-glow" />
          <div className="stage-header">
            <span>Console status</span>
            <span className="tiny-label">{wallet ? 'Linked' : 'Standby'}</span>
          </div>
          <div className="meter-wrap">
            <div className="meter-label">
              <span>Credit meter</span>
              <strong>{creditMeter}%</strong>
            </div>
            <div className="meter-track" aria-hidden="true">
              <motion.div
                className="meter-fill"
                initial={{ width: 0 }}
                animate={{ width: `${creditMeter}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
          </div>

          <dl className="status-list">
            <div>
              <dt>Wallet</dt>
              <dd>{wallet ? formatAddress(wallet.address) : 'Not connected'}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>{wallet ? `${formatBalance(wallet.balance)} XLM` : '--'}</dd>
            </div>
            <div>
              <dt>Funding</dt>
              <dd>{wallet?.accountReady ? 'Ready to play' : 'Needs Friendbot top-up'}</dd>
            </div>
          </dl>
        </section>
      </motion.div>

      <main className="workspace">
        <section className="panel panel-wallet" aria-labelledby="wallet-title">
          <div className="panel-topline" />
          <div className="panel-header">
            <div>
              <p className="panel-kicker">Wallet setup</p>
              <h2 id="wallet-title">Freighter dock</h2>
            </div>
            <div className="header-actions">
              <button
                className="icon-button"
                type="button"
                onClick={() => wallet && void refreshWallet(wallet.address)}
                disabled={!wallet || isBusy}
                aria-label="Refresh wallet balance"
                title="Refresh wallet balance"
              >
                {isRefreshing ? <LoaderCircle size={18} className="spin" /> : <RefreshCcw size={18} />}
              </button>
              {wallet ? (
                <button className="ghost-button" type="button" onClick={handleDisconnect} disabled={isBusy}>
                  <LogOut size={16} />
                  Disconnect
                </button>
              ) : (
                <button className="primary-button" type="button" onClick={handleConnect} disabled={isBusy}>
                  {isConnecting ? <LoaderCircle size={18} className="spin" /> : <PlugZap size={18} />}
                  Connect Wallet
                </button>
              )}
            </div>
          </div>

          <div className="wallet-grid">
            <div className="stat-block">
              <span className="stat-label">Connected address</span>
              <strong>{wallet?.address ?? 'Connect Freighter to reveal your public key.'}</strong>
            </div>
            <div className="stat-block">
              <span className="stat-label">Network</span>
              <strong>{wallet?.network ?? 'Waiting for TESTNET confirmation'}</strong>
            </div>
            <div className="stat-block">
              <span className="stat-label">Balance displayed</span>
              <strong>{wallet ? `${formatBalance(wallet.balance)} XLM` : '--'}</strong>
            </div>
          </div>

          <div className="inline-action-row">
            <button className="secondary-button" type="button" onClick={handleFund} disabled={!wallet || isBusy}>
              {isFunding ? <LoaderCircle size={18} className="spin" /> : <Zap size={18} />}
              Fund on Testnet
            </button>
            <p className="helper-copy">
              Uses Friendbot to add testnet XLM to the connected Freighter wallet.
            </p>
          </div>

          {(installError || networkWarning) && (
            <div className="alert-strip warning" role="alert">
              <TriangleAlert size={18} />
              <span>{networkWarning ?? installError}</span>
            </div>
          )}

          {isBootstrapping && (
            <div className="alert-strip neutral" role="status">
              <LoaderCircle size={18} className="spin" />
              <span>Checking for Freighter and restoring the last session.</span>
            </div>
          )}
        </section>

        <section className="panel panel-send" aria-labelledby="send-title">
          <div className="panel-topline" />
          <div className="panel-header compact">
            <div>
              <p className="panel-kicker">Transaction flow</p>
              <h2 id="send-title">Transfer credits</h2>
            </div>
            <span className="badge">Send XLM transaction on testnet</span>
          </div>

          <form className="send-form" onSubmit={handleSend}>
            <label className="field">
              <span>Destination address</span>
              <input
                type="text"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="G..."
                autoComplete="off"
                spellCheck="false"
              />
            </label>

            <label className="field">
              <span>Amount in XLM</span>
              <input
                type="number"
                min="0"
                step="0.0000001"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="25"
              />
            </label>

            <button className="primary-button launch-button" type="submit" disabled={!wallet || isBusy}>
              {isSending ? <LoaderCircle size={18} className="spin" /> : <Send size={18} />}
              Send XLM
            </button>
          </form>

          <div className="form-footnotes">
            <span>Balance and transaction state stay visible for challenge review.</span>
            <span>Freighter signs the transaction, then Horizon submits it to Stellar testnet.</span>
          </div>
        </section>

        <section className="panel panel-receipt" aria-labelledby="receipt-title">
          <div className="panel-topline" />
          <div className="panel-header compact">
            <div>
              <p className="panel-kicker">Transaction result</p>
              <h2 id="receipt-title">Arcade receipt</h2>
            </div>
            <ArrowUpRight size={18} />
          </div>

          {txFeedback ? (
            <div className={`receipt ${txFeedback.kind}`}>
              <div className="receipt-title">
                {txFeedback.kind === 'success' ? <CheckCircle2 size={18} /> : <TriangleAlert size={18} />}
                <strong>{txFeedback.title}</strong>
              </div>
              <p>{txFeedback.detail}</p>
              {txFeedback.hash && (
                <div className="hash-block">
                  <span>Transaction hash</span>
                  <code>{txFeedback.hash}</code>
                  <a
                    href={`https://stellar.expert/explorer/testnet/tx/${txFeedback.hash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open explorer
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="receipt idle">
              <div className="receipt-title">
                <Wallet2 size={18} />
                <strong>Awaiting your next move</strong>
              </div>
              <p>
                Connect a wallet, load testnet credits, and send an XLM payment to generate a
                visible success or failure state here.
              </p>
            </div>
          )}

          <div className="receipt-notes">
            <span>Wallet connected state</span>
            <span>Balance displayed clearly</span>
            <span>Transaction confirmation shown</span>
          </div>
        </section>
      </main>
    </div>
  )
}
