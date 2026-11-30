# bun scripts/record-conventions.ts が .decopin-demo/conventions/dev/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
# dev は before のコピーをその場で書き換えるので、__after には切り替えない
Output site/assets/conventions/dev.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 760
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/dev/before && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "cat app/hello/cmd.tsx"
Sleep 400ms
Enter
Sleep 2s
Type "tsc --noEmit && echo ok"
Sleep 400ms
Enter
Sleep 3s
Type "decopin dev --annotate"
Sleep 400ms
Enter
Sleep 4s
Ctrl+C
Sleep 800ms
Type "cat app/hello/cmd.tsx"
Sleep 400ms
Enter
Sleep 2s
Type "tsc --noEmit && echo ok"
Sleep 400ms
Enter
Sleep 10s
