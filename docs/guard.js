'use strict';
// This module has no I/O. Only return a category, never matched text.
const LumaGuard = (() => {
  const rules = [
    ['privateKey', /-----BEGIN (?:[A-Z0-9]+[ -]){0,4}PRIVATE KEY(?: BLOCK)?-----/i],
    ['github', /\b(?:gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{40,})/i],
    ['service', /\b(?:sk-(?:[a-z]+-)?[a-z0-9_-]{20,}|[sr]k_(?:live|test)_[a-z0-9]{16,}|AIza[\w-]{32,}|(?:AKIA|ASIA)[A-Z0-9]{16}|xox[baprs]-[\w-]{16,})/i],
    ['auth', /\bBearer[ \t]+[a-z0-9._~+\/=-]{14,}|\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{12,}/i],
    ['url', /\b[a-z][\w+.-]{1,22}:\/\/[^\s/:@]{1,160}:[^\s/@]{4,512}@/i],
    // An unquoted function call is an expression, while quoted values can still be secrets.
    ['assignment', /(?:^|[^a-z0-9])(?:[\w.-]{0,60}[_-])?(?:api[_-]?key|access[_-]?key(?:[_-]?id)?|(?:access|auth|refresh)?[_-]?token|client[_-]?secret|secret(?:[_-]?key)?|password|passwd|pwd|_authToken)["']?[ \t]{0,64}[:=][ \t]{0,64}(?!(?:[a-z_$][\w$]*\.)*[a-z_$][\w$]*[ \t]*\()["'\x60]?(?!(?:process\.env\.|import\.meta\.env\.|os\.(?:getenv|environ)|env\.|YOUR_[A-Z_]+(?:\s|["']|$)|REDACTED(?:\s|["']|$)))[a-z0-9_+./=@!%&:-]{8,}/im]
  ];
  function detect(text) {
    if (typeof text !== 'string') return null;
    if (text.length > 2097152) return 'limit';
    for (const [kind, re] of rules) if (re.test(text)) return kind;
    return null;
  }
  function sensitiveFile(path) {
    return /^(?:\.env(?:\..+)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|dsa|ecdsa|ed25519)|credentials\.json|.+\.(?:key|pem|pfx|p12))$/i.test(path.split(/[\\/]/).pop())
      && !/\.(?:example|sample|template|dist)$/i.test(path);
  }
  return {detect, sensitiveFile};
})();
if (typeof module !== 'undefined') module.exports = LumaGuard;
