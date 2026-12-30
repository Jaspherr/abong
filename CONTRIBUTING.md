# Contributing to Kasya

Every change goes through a branch and a pull request, however small. Nobody commits directly to `main`, because Vercel deploys it after each merge.

Run all commands from the project root. The examples add a share button to listings, so swap in your own names.

## 1. Update main

```bash
git switch main
git pull --ff-only
npm install
```

## 2. Create a branch

Name it with a type and a few words.

```bash
git switch -c feat/share-listing
```

| Type | Use it for | Example branch |
|---|---|---|
| `feat/` | Something new for users | `feat/share-listing` |
| `fix/` | A bug | `fix/viewing-date` |
| `refactor/` | Restructuring code that behaves the same | `refactor/rename-apps-to-frontend` |
| `style/` | Appearance or formatting only | `style/card-spacing` |
| `docs/` | Documentation only | `docs/contributing-guide` |
| `chore/` | Dependencies, config and tooling | `chore/update-vite` |

## 3. Make one focused change

Keep each branch to one thing. If you notice something unrelated, give it its own branch. Code conventions are in [CLAUDE.md](CLAUDE.md).

## 4. Run the checks

```bash
npm run check
npm run test:e2e
```

`check` runs the typecheck, lint and build. `test:e2e` runs the Playwright tests and needs Google Chrome installed.

Run both before you push. On a pull request, Vercel only checks that the app builds, so it won't catch lint errors or failing tests.

## 5. Commit

Look at what changed, then commit with a message that starts with the same type as your branch.

```bash
git status
git add .
git commit -m "feat: add a share button to listings"
```

You can add the area in brackets, such as `feat(discovery): add featured listings`.

## 6. Push and open a pull request

```bash
git push -u origin feat/share-listing
gh pr create --base main --fill
```

`gh` is the [GitHub CLI](https://cli.github.com). Without it, push the branch and open the pull request on GitHub. Say what changed and how you checked it, and add screenshots if the screen looks different.

## 7. Merge once the checks pass

```bash
gh pr checks --watch
gh pr merge --merge
```

On GitHub, that's **Create a merge commit**. Open the Vercel preview linked on the pull request before you merge.

## 8. Delete the branch

```bash
git switch main
git pull --ff-only
git branch -d feat/share-listing
git push origin --delete feat/share-listing
```

## When something goes wrong

### You started working on main

If you haven't committed yet, create the branch now. Your changes come with you.

```bash
git switch -c feat/share-listing
```

If you committed but haven't pushed, create the branch, then move `main` back to match GitHub. Your commits stay on the new branch.

```bash
git switch -c feat/share-listing
git branch -f main origin/main
```

If you already pushed to `main`, don't force-push. Undo it with a revert, as shown under "You merged something bad".

### Your branch has merge conflicts

Bring the latest `main` into your branch.

```bash
git switch feat/share-listing
git fetch origin
git merge origin/main
```

Open each file Git lists, keep the right lines, and delete the `<<<<<<<`, `=======` and `>>>>>>>` markers. Then finish the merge, run the checks again and push.

```bash
git add .
git commit --no-edit
npm run check
npm run test:e2e
git push
```

If `package-lock.json` conflicts, fix `package.json` first, then run `npm install` to rebuild the lock file. To give up and go back to where you were, run `git merge --abort`.

### You merged something bad

Don't rewrite `main`. Add a commit that reverses the merge, through a pull request like any other change. The **Revert** button on the merged pull request does this for you, or you can do it yourself:

```bash
git switch main
git pull --ff-only
git log --merges --oneline -5
git switch -c fix/undo-share-listing
git revert -m 1 abc1234
git push -u origin fix/undo-share-listing
gh pr create --base main --fill
```

Replace `abc1234` with the hash of the bad merge from the `git log` list. For an ordinary commit, leave out `-m 1`.

To bring the work back later, revert the revert on a new branch, then add your fix. Merging the old branch again won't restore it.
