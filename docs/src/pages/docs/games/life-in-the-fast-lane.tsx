// The game was renamed; this keeps the page's former address working.
import type {ReactNode} from 'react';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Layout from '@theme/Layout';

export default function Moved(): ReactNode {
  const to = useBaseUrl('/docs/games/goose-in-the-bus-lane');
  return (
    <Layout title="Page moved">
      <Head>
        <meta httpEquiv="refresh" content={`0; url=${to}`} />
      </Head>
      <main className="container margin-vert--lg">
        <p>This page is now <Link to="/docs/games/goose-in-the-bus-lane">Goose in the Bus Lane</Link>.</p>
      </main>
    </Layout>
  );
}
