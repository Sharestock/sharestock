import { NextResponse } from 'next/server'

/**
 * Android App Links verification for the Sharestock APK.
 * Served at /.well-known/assetlinks.json through the rewrite in next.config.ts,
 * because a dotted folder is easy for the App Router to skip.
 *
 * Fingerprint is the SHA-256 of the release certificate that signs sharestock.apk.
 */
const ASSET_LINKS = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'app.sharestock.mobile',
      sha256_cert_fingerprints: [
        '79:C5:46:8C:20:B9:E6:3D:6E:49:AE:05:27:98:33:81:94:AD:12:34:78:EC:E7:1C:80:4D:E0:1E:4A:82:96:4E',
      ],
    },
  },
]

export function GET() {
  return NextResponse.json(ASSET_LINKS, {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=300',
    },
  })
}
