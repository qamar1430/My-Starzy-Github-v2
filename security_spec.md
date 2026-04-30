# Invariant: A user's profile must exist securely.
# Invariant: Repositories and Workspaces must strictly trace back to an ownerId.

# 1. Payload: Identity Override - User attempts to mutate their own role or spoof another's profile
# 2. Payload: Missing Core Property - User sends a profile update devoid of 'plan'
# 3. Payload: Poisoned Repo String - User attempts to upload 2MB text in 'repoFullName'.
# 4. Payload: Creation Gap - Creating a Workspace missing the 'ownerId'
# 5. Payload: Access Overreach - Viewing a workspace belonging to another user.
# 6. Payload: Invalid Type - Passing an array to 'projectName'
# 7. Payload: Timestamp Spoof - Updating `updatedAt` to an old timestamp.
# 8. Payload: Relational Orphan - Creating a workspace without passing a valid existing ownerId match.
# 9. Payload: Excessive Array/Keys - Workspace payloads with extra unexpected data keys.
# 10. Payload: List Query Exhaustion - Blanket reads on '/repos'
# 11. Payload: Invalid Repo Link - Repo object creation without actual data
# 12. Payload: Privilege Escalation - Submitting admin commands via user profile.
