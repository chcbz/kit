# Self-host EPUB SMIL Lab with Nginx

For an ebook production team, one static copy lets editors use the same checker without installing a CLI or putting manuscripts on a shared drive. Each editor chooses a local EPUB 3 or SMIL file. The browser checks the timing and saves CSV reports. No application server, database, account, analytics or API keys. **Do not put your own books or reports in the web root.**

For one workstation, you can simply open the extracted `index.html` without a server. [Try the browser edition](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/) instead if you just want to see the tools. The hosted web edition includes additional links and an optional review offer; neither is needed here.

## Start a private instance

From the root of the Kit repository, use a fresh directory, Nginx, curl, unzip and sha256sum. No site build is needed. These commands use the [1.6.0 release](https://github.com/chcbz/kit/releases/tag/epub-smil-lab-v1.6.0), not the main branch's generated site.

```sh
(
  set -eu
  work=$(mktemp -d)
  echo "Working directory: $work"
  cp docs/smil-host/nginx.conf "$work/"
  cd "$work"
  mkdir logs
  curl -fL -o lab.zip https://github.com/chcbz/kit/releases/download/epub-smil-lab-v1.6.0/epub-smil-lab-1.6.0.zip
  echo '62d9a7ebb71e283b68598ff9cf44a2e25655190169c73ef8806999079fdba1c9  lab.zip' | sha256sum -c -
  unzip -q lab.zip
  nginx -p "$work/" -c nginx.conf -t
  nginx -p "$work/" -c nginx.conf
)
```

Open <http://127.0.0.1:8787/> on the same machine. The separate foreground process should be stopped with Ctrl+C. Do not reload the system Nginx service. Older system packages may warn about the default system log before reading the standalone configuration; on Nginx 1.19.5+ you can add `-e stderr` to both commands. Do not run as root.

For a team, host **only the contents of `epub-smil-lab/`** together under a dedicated path ending in a slash on an existing private HTTPS server with access controls. Preserve filenames, MIME types, read-only methods and the content security policy in [nginx.conf](nginx.conf). Do not expose the example listener to the public internet. No server-side job state is shared; a reload clears progress. Server or proxy logs can still record ordinary asset requests.

## Check the installation without a manuscript

1. On the page, download the metadata-only example with two SMIL members. Select that EPUB in the file picker and choose **Check up to 10 unchecked**.
2. Expect two checked members and one flagged member. Revisit it and run: the first transition has a 0.2 s gap and the second a 0.25 s overlap.
3. Download the member summary and clip positions CSVs. The two position rows should be `1,2,gap` and `2,3,overlap`. They identify positions, not passages or audio files. Check the recording separately: silence and overlap may be intentional. The tool does not listen, repair files or verify continuity between chapters.

With Playwright and Chromium installed, run this from another terminal at the repository root:

```sh
node ops/check-smil-host.cjs /path/to/playwright /path/to/chromium
```

The test uses the loopback instance. It rejects external requests and all requests after selecting the example, checks batch results and verifies both CSV exports at a 320px viewport. It is a test of the included example, not a guarantee about third-party proxies or browser extensions.
