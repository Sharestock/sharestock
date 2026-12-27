import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { brand } from '@/lib/brand'
import { CHAIN_NAME } from '@/lib/config'

export const metadata: Metadata = {
  title: 'Get the app',
  description: `${brand.name} for Android as a direct APK download, with iOS coming soon. Send memecoins and stocks on ${CHAIN_NAME} from your phone.`,
}

const APK_PATH = '/sharestock.apk'

const STEPS = [
  {
    title: 'Download the APK',
    body: `Tap the button on your Android phone. The file comes straight from this site, nothing in between.`,
  },
  {
    title: 'Allow the install',
    body: 'Android asks you to allow installs from your browser the first time. That prompt appears because we ship outside the Play Store, not because anything is wrong.',
  },
  {
    title: `Open ${brand.name}`,
    body: 'Create your wallet in one tap. The key is generated on your phone, stored in the system keystore, and never leaves the device.',
  },
]

const FEATURES = [
  {
    title: 'Everything the site does',
    body: 'Pick a memecoin or a stock, pay once with SOL, get a private claim link that carries the whole gift.',
  },
  {
    title: 'Claim links open the app',
    body: `A ${brand.wordmark} claim link opens straight in the app, and claiming is still gasless. The relayer pays the network fee.`,
  },
  {
    title: 'A wallet that stays yours',
    body: 'Self-custodied, on your device. Back up the key from the profile tab whenever you like.',
  },
]

export default function AppPage() {
  return (
    <div className="mx-auto max-w-[880px] px-5 pb-24 pt-10 sm:pt-16">
      <header className="mx-auto max-w-[560px] text-center">
        <p className="text-12 font-medium uppercase tracking-[0.08em] text-dim">The app</p>
        <h1 className="mt-3 text-44 font-normal text-balance">
          {brand.name} in your pocket
        </h1>
        <p className="mt-5 text-15 text-dim">
          The full product as a native app. Send a memecoin or a stock from the couch, claim one
          from a DM, and watch it land in a wallet that lives on your phone.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <a
            href={APK_PATH}
            download
            className="inline-flex h-12 items-center gap-2 rounded-button bg-accent px-6 text-15 font-normal text-on-accent transition-colors duration-150 hover:bg-accent-hover"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 3.5v11.2M7.2 10.8 12 15.6l4.8-4.8M5 20.5h14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Download APK
          </a>
          <span aria-label="Coming soon on the App Store" className="opacity-55">
            <Image src="/badges/app-store-coming-soon.svg" alt="Coming soon on the App Store" width={162} height={48} className="h-12 w-auto" />
          </span>
        </div>
        <p className="mt-4 text-12 text-dim">
          Android 7.0 or newer. iOS is on the way.
        </p>
      </header>

      <section className="mt-14 rounded-hero border border-line bg-surface p-7 sm:p-9">
        <h2 className="text-22 font-normal">Install in three steps</h2>
        <ol className="mt-6 divide-y divide-line">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4 py-4 first:pt-0 last:pb-0">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-raised text-12 font-medium text-text">
                {index + 1}
              </span>
              <span>
                <span className="block text-15 font-medium">{step.title}</span>
                <span className="mt-1 block text-13 leading-[1.7] text-dim">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-3">
        {FEATURES.map((feature) => (
          <div
            key={feature.title}
            className="rounded-hero border border-line bg-surface p-6"
          >
            <h3 className="font-medium">{feature.title}</h3>
            <p className="mt-1.5 text-13 leading-[1.7] text-dim">{feature.body}</p>
          </div>
        ))}
      </section>

      <p className="mx-auto mt-10 max-w-[56ch] text-center text-12 leading-[1.7] text-dim">
        The APK is signed by us and served from this domain. If your phone warns about installing
        from the browser, that is Android being properly cautious about apps outside the Play
        Store. Prefer the web?{' '}
        <Link href="/send" className="text-text underline underline-offset-4">
          Everything works right here
        </Link>
        .
      </p>
    </div>
  )
}
