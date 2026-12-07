/** Minimal page that mounts the OnlyOffice editor with a signed config. Served from our route, framed by the Editor tab. */
export const renderEditorShellHtml = (
  onlyofficePublicUrl: string,
  signedConfigJson: string,
): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Contract editor</title>
<style>html,body{margin:0;height:100%;background:#f7f7f7;font:14px -apple-system,system-ui,sans-serif;color:#555}#placeholder{height:100%}#status{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}</style>
</head>
<body>
<div id="status">Loading editor…</div>
<div id="placeholder"></div>
<script src="${onlyofficePublicUrl}/web-apps/apps/api/documents/api.js"></script>
<script>
(function(){
  var config = ${signedConfigJson};
  var status = document.getElementById('status');
  config.events = {
    onAppReady: function(){ status.style.display = 'none'; },
    onError: function(e){ status.textContent = 'Editor error: ' + JSON.stringify(e && e.data); status.style.display = 'flex'; }
  };
  if (!window.DocsAPI) { status.textContent = 'OnlyOffice is not reachable at ${onlyofficePublicUrl}'; return; }
  window.editor = new DocsAPI.DocEditor('placeholder', config);
})();
</script>
</body>
</html>`;
