# bun scripts/record-conventions.ts が .decopin-demo/conventions/shell/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
Output site/assets/conventions/shell.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 640
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/shell/before && __PS='\w $ ' && __AFTER='export HOME=$PWD && mkdir -p projects/api' && mkdir -p projects/api && export HOME=$PWD && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "ls app/go"
Sleep 400ms
Enter
Sleep 800ms
Type `eval "$(mycli __shell bash)"`
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli go api"
Sleep 400ms
Enter
Sleep 1.5s

Hide
Type "__after"
Enter
Sleep 500ms
Show

Type "# add app/go/shell.tsx"
Enter
Sleep 600ms
Type "cat app/go/shell.tsx"
Sleep 400ms
Enter
Sleep 2.5s
Type "mycli go api"
Sleep 400ms
Enter
Sleep 10s
