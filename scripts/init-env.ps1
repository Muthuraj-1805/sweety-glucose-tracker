$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$environmentFile = Join-Path $projectRoot '.env'
if (Test-Path -LiteralPath $environmentFile) { throw '.env already exists; refusing to overwrite local credentials.' }
$helperName = 'sweety-env-' + [Guid]::NewGuid().ToString('N')
try {
    docker create --name $helperName --workdir /app node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f node /app/env.mjs | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create Docker environment helper.' }
    docker cp (Join-Path $PSScriptRoot 'env.mjs') "${helperName}:/app/env.mjs"
    if ($LASTEXITCODE -ne 0) { throw 'Cannot copy environment generator.' }
    $generated = docker start --attach $helperName
    $helperExit = docker inspect --format '{{.State.ExitCode}}' $helperName
    if ($helperExit -ne '0') { throw 'Environment generation failed.' }
    [IO.File]::WriteAllLines($environmentFile, [string[]]$generated, [Text.UTF8Encoding]::new($false))
    Write-Output 'Created .env with random local-only credentials. Keep this file private.'
} finally {
    docker rm $helperName 2>$null | Out-Null
}
