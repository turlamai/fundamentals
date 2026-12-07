# Folio publication adapter

Run the following from the book root with full Racket 9.3. The same Folio commit
is pinned in [CI](../.github/workflows/book-validation.yml).

```sh
git clone https://github.com/turlamai/folio.git /tmp/fundamentals-folio
git -C /tmp/fundamentals-folio checkout --detach b95ea4698fab69908b17ecd006f77bd400c6fb16
export PLTUSERHOME=$(mktemp -d)
/tmp/fundamentals-folio/scripts/install
raco folio build
raco folio check
python3 -m http.server 8765 --directory dist
```

Use a new target with `raco folio --output <path> build` to rebuild while the
previous output is still present. The manuscript adapter owns the book's URLs
and editorial checks. Folio owns reading, styling, indexing and rendering.

The homepage directory uses Folio's `grouped-directory` and the book-owned
`pollen-pilot/directory.rktd` outline. Keep all 28 entries exactly once; the
chapter index and 18 historical redirects are independent of grouping.
