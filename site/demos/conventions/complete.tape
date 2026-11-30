# bun scripts/record-conventions.ts が .decopin-demo/conventions/complete/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
Output site/assets/conventions/complete.mp4
Set Shell "zsh"
Set FontSize 18
Set Width 960
Set Height 660
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/complete/before && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "ls app/deploy"
Sleep 400ms
Enter
Sleep 800ms
Type "mycli deploy "
Sleep 400ms
Tab
Sleep 3s
Ctrl+C
Sleep 800ms

Hide
Type "__after"
Enter
Sleep 500ms
Show

Type "# add app/deploy/complete.tsx"
Enter
Sleep 600ms
Type "cat app/deploy/complete.tsx"
Sleep 400ms
Enter
Sleep 2.5s
Type "mycli deploy "
Sleep 400ms
Tab
Sleep 10s
