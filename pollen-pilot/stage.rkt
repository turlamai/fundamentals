#lang racket/base
(require racket/file racket/path racket/list racket/string racket/runtime-path json "tables.rkt")
(define-runtime-path pilot ".")
(define chapters (build-path pilot 'up "chapters"))
(define output (build-path pilot "ch"))
(make-directory* output)
(define files
  (sort (filter (lambda (p) (regexp-match? #rx"[.]md$" (path->string p)))
                (directory-list chapters))
        string<? #:key path->string))
(define entries
  (for/list ([p (in-list files)])
    (define name (path->string p))
    (define slug (substring name 0 (- (string-length name) 3)))
    (define source (file->string (build-path chapters p)))
    (define heading (regexp-match #px"(?m:^# +([^\r\n]+))" source))
    (unless heading (error 'stage "Missing title in ~a" name))
    (define escaped (string-replace (publication-tables source) "◊" "◊|\"◊\"|"))
    (display-to-file (string-append "#lang pollen\n" escaped)
                     (build-path output (string-append slug ".html.pmd"))
                     #:exists 'truncate/replace)
    (hasheq 'slug slug 'title (string-trim (cadr heading))
            'url (string-append "ch/" slug ".html") 'text source)))
(call-with-output-file (build-path pilot "chapters.js")
  (lambda (out)
    (display "window.BOOK_CHAPTERS = " out)
    (write-json entries out)
    (display ";\n" out))
  #:exists 'truncate/replace)
(printf "Staged ~a chapters and generated index\n" (length files))

;; Preserve the historical deep links from the previous publication.
(define aliases
  '(("06-os.html" . "07-os.html")
    ("07-data-shapes.html" . "08-data-shapes.html")
    ("08-network.html" . "09-network.html")
    ("09-cloud.html" . "10-cloud.html")
    ("10-ai-landscape.html" . "11-ai-landscape.html")
    ("11-ai-collab.html" . "12-ai-collab.html")
    ("12-deploy.html" . "13-deploy.html")
    ("13-debug.html" . "14-debug.html")
    ("14-secrets.html" . "15-secrets.html")
    ("15-cost.html" . "16-cost.html")
    ("16-data.html" . "17-data.html")
    ("17-versions.html" . "18-versions.html")
    ("18-security.html" . "19-security.html")
    ("19-crypto.html" . "20-crypto.html")
    ("20-privacy.html" . "21-privacy.html")
    ("21-ask-for-help.html" . "22-ask-for-help.html")
    ("22-maintenance.html" . "23-maintenance.html")
    ("23-50-questions.html" . "24-50-questions.html")))
(for ([alias (in-list aliases)])
  (define destination (cdr alias))
  (unless (file-exists? (build-path output (string-append destination ".pmd")))
    (error 'stage "Invalid legacy redirect: ~a" alias))
  (display-to-file
   (format "<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta http-equiv=\"refresh\" content=\"0;url=~a\"><link rel=\"canonical\" href=\"~a\"><title>章节已迁移</title></head><body><p>章节已迁移。<a href=\"~a\">继续阅读</a></p></body></html>" destination destination destination)
   (build-path output (car alias)) #:exists 'truncate/replace))

;; Generate a static directory fragment from the same chapter index.
(define (toc-escape s)
  (string-replace (string-replace (string-replace (string-replace s "&" "&amp;") "<" "&lt;") ">" "&gt;") "\"" "&quot;"))
(call-with-output-file (build-path pilot "static-toc.html")
  (lambda (out)
    (display "<ol>" out)
    (for ([entry (in-list entries)])
      (fprintf out "<li><a href=\"~a\">~a</a></li>"
               (toc-escape (hash-ref entry 'url)) (toc-escape (hash-ref entry 'title))))
    (display "</ol>" out))
  #:exists 'truncate/replace)

;; Insert literal HTML into the homepage template before Pollen evaluates it.
;; This avoids relying on template evaluation to treat a string as markup.
(define homepage-template (build-path pilot "template.html"))
(define original-template (file->string homepage-template))
(define toc-marker "<!-- STATIC_TOC -->")
(define toc-fragment (file->string (build-path pilot "static-toc.html")))
(cond
  [(string-contains? original-template toc-marker)
   (display-to-file (string-replace original-template toc-marker
                                   (string-append "<!-- STATIC_TOC_START -->" toc-fragment "<!-- STATIC_TOC_END -->"))
                    homepage-template #:exists 'truncate/replace)]
  [(regexp-match? #px"(?s:<!-- STATIC_TOC_START -->.*?<!-- STATIC_TOC_END -->)" original-template)
   (display-to-file
    (regexp-replace #px"(?s:<!-- STATIC_TOC_START -->.*?<!-- STATIC_TOC_END -->)" original-template
                    (lambda (_) (string-append "<!-- STATIC_TOC_START -->" toc-fragment "<!-- STATIC_TOC_END -->")))
    homepage-template #:exists 'truncate/replace)]
  [else (error 'stage "Missing static TOC marker")])
