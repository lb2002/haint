Execute haint-core tasks 14.1 and 14.2 from .kiro/specs/haint-core/tasks.md, using the exact drafts in docs/drafts/kiro-configs.md sections C (warden agent) and D (Haint Power: plugin.json, mcp.json, skills/haint-responder/SKILL.md). Nothing else.
CHECK: kiro-cli agent validate .kiro/agents/warden.json passes.
CHECK: The power folder has plugin.json with $schema, name, version, description, author.name and keywords, and mcp.json with $schema and an mcpServers entry of type stdio.
CHECK (Linus, IDE): Powers panel, Add Custom Power, Import power from a folder. It installs, and haint_check is callable. Record the tool_name the hook payload shows for the power's server.
