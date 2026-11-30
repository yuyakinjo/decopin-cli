# bun scripts/record-conventions.ts が .decopin-demo/conventions/argv/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
Output site/assets/conventions/argv.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 1160
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/argv/before && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "ls app/hello"
Sleep 400ms
Enter
Sleep 800ms
Type "mycli hello world --times 2"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli hello world --times 9"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli hello --help"
Sleep 400ms
Enter
Sleep 1.5s

Hide
Type "__after"
Enter
Sleep 500ms
Show

Type "# add app/hello/argv.tsx"
Enter
Sleep 600ms
Type "cat app/hello/argv.tsx"
Sleep 400ms
Enter
Sleep 2.5s
Type "mycli hello world --times 2"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli hello world --times 9"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli hello --help"
Sleep 400ms
Enter
Sleep 10s
