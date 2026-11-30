# bun scripts/record-conventions.ts が .decopin-demo/conventions/cmd/{before,after} に
# site/demos/conventions/cmd/app を build してから実行する (before は app/hello/cmd.tsx 抜き)
# env.sh (プロンプト、PATH、cat を bat に) は record-conventions.ts が書く
Output site/assets/conventions/cmd.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 1000
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/cmd/before && . ../../env.sh && __use . && clear`
Enter
Sleep 300ms
Show

Type "ls app/hello"
Sleep 300ms
Enter
Sleep 800ms
Type "mycli hello world"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli --help"
Sleep 400ms
Enter
Sleep 2s

Hide
Type "__after"
Enter
Sleep 200ms
Show

Type "# add app/hello/cmd.tsx"
Enter
Sleep 600ms
Type "cat app/hello/cmd.tsx"
Sleep 300ms
Enter
Sleep 2.5s
Type "mycli hello world"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli --help"
Sleep 400ms
Enter
Sleep 10s
