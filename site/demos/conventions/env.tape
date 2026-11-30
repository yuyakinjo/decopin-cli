# bun scripts/record-conventions.ts が .decopin-demo/conventions/env/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
Output site/assets/conventions/env.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 890
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/env/before && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "ls app"
Sleep 400ms
Enter
Sleep 800ms
Type "mycli config"
Sleep 400ms
Enter
Sleep 1.5s
Type "DECOPIN_LOG=debug mycli config"
Sleep 400ms
Enter
Sleep 1.5s
Type "DECOPIN_LOG=verbose mycli config"
Sleep 400ms
Enter
Sleep 1.5s

Hide
Type "__after"
Enter
Sleep 500ms
Show

Type "# add app/env.tsx"
Enter
Sleep 600ms
Type "cat app/env.tsx"
Sleep 400ms
Enter
Sleep 2.5s
Type "mycli config"
Sleep 400ms
Enter
Sleep 1.5s
Type "DECOPIN_LOG=debug mycli config"
Sleep 400ms
Enter
Sleep 1.5s
Type "DECOPIN_LOG=verbose mycli config"
Sleep 400ms
Enter
Sleep 10s
