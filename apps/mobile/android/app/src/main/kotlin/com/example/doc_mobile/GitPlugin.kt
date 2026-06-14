package com.example.doc_mobile

import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import org.eclipse.jgit.api.Git
import org.eclipse.jgit.lib.Repository
import org.eclipse.jgit.storage.file.FileRepositoryBuilder
import org.eclipse.jgit.transport.RefSpec
import org.eclipse.jgit.transport.UsernamePasswordCredentialsProvider
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

class GitPlugin private constructor() : MethodChannel.MethodCallHandler {
    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    companion object {
        private const val CHANNEL = "com.doc.mobile/git"

        fun register(messenger: BinaryMessenger) {
            val channel = MethodChannel(messenger, CHANNEL)
            channel.setMethodCallHandler(GitPlugin())
        }
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "git.clone" -> handleClone(call, result)
            "git.status" -> handleStatus(call, result)
            "git.sync" -> handleSync(call, result)
            "git.fileHistory" -> handleFileHistory(call, result)
            "git.readFileAtCommit" -> handleReadFileAtCommit(call, result)
            "git.fileDiff" -> handleFileDiff(call, result)
            else -> result.notImplemented()
        }
    }

    private fun handleClone(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)
        val remoteUrl = call.argument<String>("remoteUrl") ?: return result.error("INVALID_ARGS", "remoteUrl required", null)
        val token = call.argument<String>("token") ?: ""
        val branch = call.argument<String>("branch") ?: "main"

        executor.execute {
            try {
                val dir = File(repoPath)
                // Create directory if not exists
                if (!dir.exists()) {
                    dir.mkdirs()
                }
                val files = dir.listFiles()
                if (files != null && files.isNotEmpty()) {
                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to false,
                            "status" to "error",
                            "code" to "WORKSPACE_NOT_EMPTY",
                            "message" to "Workspace is not empty."
                        ))
                    }
                    return@execute
                }

                if (token.isEmpty()) {
                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to false,
                            "status" to "error",
                            "code" to "TOKEN_MISSING",
                            "message" to "Git token is not configured."
                        ))
                    }
                    return@execute
                }

                val credentials = UsernamePasswordCredentialsProvider("token", token)

                // Try with specified branch first; if remote default is different, JGit will handle it
                Git.cloneRepository()
                    .setURI(remoteUrl)
                    .setDirectory(dir)
                    .setBranch(branch)
                    .setCredentialsProvider(credentials)
                    .call()

                mainHandler.post {
                    result.success(mapOf(
                        "ok" to true,
                        "status" to "synced",
                        "message" to "Clone successful",
                        "branch" to branch
                    ))
                }
            } catch (e: Exception) {
                val msg = e.message ?: "Unknown error"
                val code = when {
                    msg.contains("Authentication", ignoreCase = true) -> "AUTH_FAILED"
                    msg.contains("not authorized", ignoreCase = true) -> "AUTH_FAILED"
                    msg.contains("timeout", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("connect", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("UnknownHost", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("not found", ignoreCase = true) -> "REPO_NOT_FOUND"
                    else -> "CLONE_FAILED"
                }
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false,
                        "status" to "error",
                        "code" to code,
                        "message" to msg
                    ))
                }
            }
        }
    }

    private fun handleStatus(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)

        executor.execute {
            try {
                val dir = File(repoPath)
                val gitDir = File(dir, ".git")
                if (!gitDir.exists()) {
                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to true,
                            "status" to "notInitialized",
                            "isGitRepo" to false
                        ))
                    }
                    return@execute
                }

                // Simpler: use Git.open() which handles the .git directory automatically
                val git = Git.open(dir)
                val repo = git.repository
                val status = git.status().call()

                val hasChanges = status.added.isNotEmpty() ||
                    status.changed.isNotEmpty() ||
                    status.modified.isNotEmpty() ||
                    status.removed.isNotEmpty() ||
                    status.missing.isNotEmpty() ||
                    status.untracked.isNotEmpty()

                val isConflicting = status.conflicting.isNotEmpty()

                val branch = try {
                    repo.branch
                } catch (e: Exception) {
                    "HEAD"
                }

                val head = try {
                    repo.resolve("HEAD")?.name?.take(7) ?: ""
                } catch (e: Exception) {
                    ""
                }

                git.close()

                val syncStatus = when {
                    isConflicting -> "conflict"
                    hasChanges -> "localModified"
                    else -> "synced"
                }

                mainHandler.post {
                    result.success(mapOf(
                        "ok" to true,
                        "status" to syncStatus,
                        "isGitRepo" to true,
                        "branch" to branch,
                        "head" to head,
                        "hasChanges" to hasChanges,
                        "isConflicting" to isConflicting,
                        "added" to status.added.size,
                        "changed" to status.changed.size,
                        "modified" to status.modified.size,
                        "removed" to status.removed.size,
                        "untracked" to status.untracked.size,
                        "conflicting" to status.conflicting.size
                    ))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false,
                        "status" to "error",
                        "code" to "UNKNOWN_GIT_ERROR",
                        "message" to (e.message ?: "Unknown error")
                    ))
                }
            }
        }
    }

    private fun handleSync(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)
        val remoteUrl = call.argument<String>("remoteUrl") ?: return result.error("INVALID_ARGS", "remoteUrl required", null)
        val token = call.argument<String>("token") ?: ""
        val branch = call.argument<String>("branch") ?: "main"
        val commitMessage = call.argument<String>("commitMessage") ?: "Doc mobile sync from Android"

        executor.execute {
            try {
                val dir = File(repoPath)
                val gitDir = File(dir, ".git")

                if (!gitDir.exists()) {
                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to false,
                            "status" to "notInitialized",
                            "code" to "REPO_NOT_INITIALIZED",
                            "message" to "Repository not initialized. Please clone first."
                        ))
                    }
                    return@execute
                }

                if (token.isEmpty()) {
                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to false,
                            "status" to "error",
                            "code" to "TOKEN_MISSING",
                            "message" to "Git token is not configured."
                        ))
                    }
                    return@execute
                }

                val git = Git.open(dir)
                val repo = git.repository
                val credentials = UsernamePasswordCredentialsProvider("token", token)

                try {
                    // Step 1: Pull from remote
                    try {
                        val pullCmd = git.pull()
                            .setCredentialsProvider(credentials)
                            .setRemoteBranchName(branch)

                        val pullResult = pullCmd.call()
                        val mergeResult = pullResult.mergeResult
                        val mergeStatusStr = mergeResult?.mergeStatus?.toString() ?: ""

                        if (mergeStatusStr.contains("CONFLICT", ignoreCase = true) ||
                            mergeStatusStr.contains("CONFLICTING", ignoreCase = true)) {
                            mainHandler.post {
                                result.success(mapOf(
                                    "ok" to false,
                                    "status" to "conflict",
                                    "code" to "CONFLICT",
                                    "message" to "Merge conflict detected. Please resolve on desktop."
                                ))
                            }
                            return@execute
                        }
                    } catch (e: Exception) {
                        val msg = e.message ?: ""
                        // If no remote branch exists yet (new repo), pull will fail — this is OK
                        if (!msg.contains("no remote", ignoreCase = true) &&
                            !msg.contains("no ref", ignoreCase = true) &&
                            !msg.contains("Could not get", ignoreCase = true)) {
                            val code = when {
                                msg.contains("Authentication", ignoreCase = true) -> "AUTH_FAILED"
                                msg.contains("timeout", ignoreCase = true) -> "NETWORK_ERROR"
                                else -> "PULL_FAILED"
                            }
                            mainHandler.post {
                                result.success(mapOf(
                                    "ok" to false,
                                    "status" to "error",
                                    "code" to code,
                                    "message" to "Pull failed: $msg"
                                ))
                            }
                            return@execute
                        }
                    }

                    // Step 2: Stage all changes (new + modified + deleted)
                    git.add().addFilepattern(".").call()
                    git.add().setUpdate(true).addFilepattern(".").call()

                    // Step 3: Check if there are actual changes to commit
                    val status = git.status().call()
                    val hasChanges = status.added.isNotEmpty() ||
                        status.changed.isNotEmpty() ||
                        status.modified.isNotEmpty() ||
                        status.removed.isNotEmpty() ||
                        status.missing.isNotEmpty()

                    if (hasChanges) {
                        val dateFormat = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
                        val dateStr = dateFormat.format(Date())
                        val message = "$commitMessage at $dateStr"

                        git.commit()
                            .setAll(true)
                            .setMessage(message)
                            .call()
                    }

                    // Step 4: Push
                    git.push()
                        .setCredentialsProvider(credentials)
                        .setRemote("origin")
                        .setRefSpecs(RefSpec("refs/heads/$branch:refs/heads/$branch"))
                        .call()

                    val head = try {
                        repo.resolve("HEAD")?.name?.take(7) ?: ""
                    } catch (e: Exception) {
                        ""
                    }

                    mainHandler.post {
                        result.success(mapOf(
                            "ok" to true,
                            "status" to "synced",
                            "message" to "Sync successful",
                            "branch" to branch,
                            "head" to head,
                            "hasChanges" to hasChanges,
                            "committed" to hasChanges
                        ))
                    }
                } finally {
                    git.close()
                }
            } catch (e: Exception) {
                val msg = e.message ?: "Unknown error"
                val code = when {
                    msg.contains("Authentication", ignoreCase = true) -> "AUTH_FAILED"
                    msg.contains("not authorized", ignoreCase = true) -> "AUTH_FAILED"
                    msg.contains("timeout", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("connect", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("UnknownHost", ignoreCase = true) -> "NETWORK_ERROR"
                    msg.contains("conflict", ignoreCase = true) -> "CONFLICT"
                    msg.contains("rejected", ignoreCase = true) -> "REJECTED"
                    msg.contains("non-fast-forward", ignoreCase = true) -> "REJECTED"
                    else -> "UNKNOWN_GIT_ERROR"
                }
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false,
                        "status" to "error",
                        "code" to code,
                        "message" to msg
                    ))
                }
            }
        }
    }

    // ── Version History ──

    private fun handleFileHistory(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)
        val relativePath = call.argument<String>("relativePath") ?: return result.error("INVALID_ARGS", "relativePath required", null)

        executor.execute {
            try {
                val dir = File(repoPath)
                if (!File(dir, ".git").exists()) {
                    mainHandler.post {
                        result.success(mapOf("ok" to false, "status" to "error", "code" to "REPO_NOT_INITIALIZED", "message" to "Not a git repo."))
                    }
                    return@execute
                }

                val git = Git.open(dir)
                val log = git.log().addPath(relativePath).call()

                val commits = log.map { commit ->
                    mapOf(
                        "hash" to commit.name,
                        "shortHash" to commit.name.take(7),
                        "message" to (commit.fullMessage?.trim() ?: ""),
                        "author" to (commit.authorIdent?.name ?: ""),
                        "timestamp" to (commit.commitTime * 1000L) // epoch millis
                    )
                }

                git.close()

                mainHandler.post {
                    result.success(mapOf(
                        "ok" to true,
                        "commits" to commits
                    ))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false, "status" to "error",
                        "code" to "UNKNOWN_GIT_ERROR", "message" to (e.message ?: "Unknown error")
                    ))
                }
            }
        }
    }

    private fun handleReadFileAtCommit(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)
        val relativePath = call.argument<String>("relativePath") ?: return result.error("INVALID_ARGS", "relativePath required", null)
        val commitHash = call.argument<String>("commitHash") ?: return result.error("INVALID_ARGS", "commitHash required", null)

        executor.execute {
            try {
                val dir = File(repoPath)
                if (!File(dir, ".git").exists()) {
                    mainHandler.post {
                        result.success(mapOf("ok" to false, "status" to "error", "code" to "REPO_NOT_INITIALIZED", "message" to "Not a git repo."))
                    }
                    return@execute
                }

                val git = Git.open(dir)
                val repo = git.repository
                val revWalk = org.eclipse.jgit.revwalk.RevWalk(repo)
                val commit = revWalk.parseCommit(repo.resolve(commitHash))
                val treeWalk = org.eclipse.jgit.treewalk.TreeWalk.forPath(repo, relativePath, commit.tree)

                val content = if (treeWalk != null) {
                    val loader = repo.open(treeWalk.getObjectId(0))
                    String(loader.bytes, Charsets.UTF_8)
                } else {
                    ""
                }

                revWalk.close()
                git.close()

                mainHandler.post {
                    result.success(mapOf(
                        "ok" to true,
                        "content" to content,
                        "commitHash" to commitHash
                    ))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false, "status" to "error",
                        "code" to "UNKNOWN_GIT_ERROR", "message" to (e.message ?: "Unknown error")
                    ))
                }
            }
        }
    }

    private fun handleFileDiff(call: MethodCall, result: MethodChannel.Result) {
        val repoPath = call.argument<String>("repoPath") ?: return result.error("INVALID_ARGS", "repoPath required", null)
        val relativePath = call.argument<String>("relativePath") ?: return result.error("INVALID_ARGS", "relativePath required", null)
        val commitHash = call.argument<String>("commitHash") ?: return result.error("INVALID_ARGS", "commitHash required", null)

        executor.execute {
            try {
                val dir = File(repoPath)
                if (!File(dir, ".git").exists()) {
                    mainHandler.post {
                        result.success(mapOf("ok" to false, "status" to "error", "code" to "REPO_NOT_INITIALIZED"))
                    }
                    return@execute
                }

                val git = Git.open(dir)
                val repo = git.repository
                val revWalk = org.eclipse.jgit.revwalk.RevWalk(repo)
                val commit = revWalk.parseCommit(repo.resolve(commitHash))

                val newTree = commit.tree
                val diffFormatter = org.eclipse.jgit.diff.DiffFormatter(org.eclipse.jgit.util.io.DisabledOutputStream.INSTANCE)
                diffFormatter.setRepository(repo)
                diffFormatter.setContext(0)

                val lines = mutableListOf<Map<String, Any>>()

                if (commit.parentCount > 0) {
                    val parentCommit = revWalk.parseCommit(commit.getParent(0))
                    val oldTree = parentCommit.tree
                    val diffs = diffFormatter.scan(oldTree, newTree)

                    for (d in diffs) {
                        if (d.newPath == relativePath || d.oldPath == relativePath) {
                            val editList = diffFormatter.toFileHeader(d).toEditList()
                            val oldLoader = repo.open(repo.resolve("${parentCommit.name}:$relativePath"))
                            val oldLines = String(oldLoader.bytes, Charsets.UTF_8).lines()
                            val newLoader = repo.open(repo.resolve("$commitHash:$relativePath"))
                            val newLines = String(newLoader.bytes, Charsets.UTF_8).lines()

                            for (edit in editList) {
                                when (edit.type) {
                                    org.eclipse.jgit.diff.Edit.Type.INSERT -> {
                                        for (i in edit.beginB until edit.endB) {
                                            if (i < newLines.size)
                                                lines.add(mapOf("kind" to "add", "line" to (i + 1), "text" to newLines[i]))
                                        }
                                    }
                                    org.eclipse.jgit.diff.Edit.Type.DELETE -> {
                                        for (i in edit.beginA until edit.endA) {
                                            if (i < oldLines.size)
                                                lines.add(mapOf("kind" to "delete", "line" to (i + 1), "text" to oldLines[i]))
                                        }
                                    }
                                    org.eclipse.jgit.diff.Edit.Type.REPLACE -> {
                                        for (i in edit.beginA until edit.endA) {
                                            if (i < oldLines.size)
                                                lines.add(mapOf("kind" to "delete", "line" to (i + 1), "text" to oldLines[i]))
                                        }
                                        for (i in edit.beginB until edit.endB) {
                                            if (i < newLines.size)
                                                lines.add(mapOf("kind" to "add", "line" to (i + 1), "text" to newLines[i]))
                                        }
                                    }
                                    else -> {}
                                }
                            }
                            break
                        }
                    }
                    oldTree?.let { /* prevent GC while in use */ }
                } else {
                    // First commit: all lines are additions
                    val newLoader = repo.open(repo.resolve("$commitHash:$relativePath"))
                    val newLines = String(newLoader.bytes, Charsets.UTF_8).lines()
                    for ((index, line) in newLines.withIndex()) {
                        lines.add(mapOf("kind" to "add", "line" to (index + 1), "text" to line))
                    }
                }

                revWalk.close()
                diffFormatter.close()
                git.close()

                mainHandler.post {
                    result.success(mapOf(
                        "ok" to true,
                        "lines" to lines
                    ))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    result.success(mapOf(
                        "ok" to false, "status" to "error",
                        "code" to "UNKNOWN_GIT_ERROR", "message" to (e.message ?: "Unknown error")
                    ))
                }
            }
        }
    }
}
