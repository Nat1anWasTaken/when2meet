<script lang="ts">
    import { Button } from "$lib/components/ui/button";
    import * as Card from "$lib/components/ui/card";
    import { Input } from "$lib/components/ui/input";
    import { Label } from "$lib/components/ui/label";
    import * as Tabs from "$lib/components/ui/tabs";
    import { m } from "$lib/paraglide/messages";
    import { localizeHref } from "$lib/paraglide/runtime";
    import { toast } from "svelte-sonner";
    import CalendarPlus from "~icons/lucide/calendar-plus";
    import Clock from "~icons/lucide/clock";
    import Copy from "~icons/lucide/copy";
    import ExternalLink from "~icons/lucide/external-link";
    import Users from "~icons/lucide/users";
    import type { PageProps } from "./$types";

    let { data }: PageProps = $props();

    let claudeCodeCommand = $derived(
        `claude mcp add --transport http --scope user when2meet ${data.mcpUrl}`
    );

    const examples = [
        {
            icon: CalendarPlus,
            title: m.ai_example_create_title(),
            prompt: m.ai_example_create_prompt()
        },
        {
            icon: Clock,
            title: m.ai_example_availability_title(),
            prompt: m.ai_example_availability_prompt()
        },
        {
            icon: Users,
            title: m.ai_example_best_time_title(),
            prompt: m.ai_example_best_time_prompt()
        }
    ];

    const hostedClients = [
        {
            value: "claude",
            steps: [
                m.ai_claude_step_1(),
                m.ai_claude_step_2(),
                m.ai_claude_step_3(),
                m.ai_claude_step_4()
            ],
            note: m.ai_claude_note(),
            href: "https://claude.ai/customize/connectors",
            linkLabel: m.ai_claude_open()
        },
        {
            value: "chatgpt",
            steps: [
                m.ai_chatgpt_step_1(),
                m.ai_chatgpt_step_2(),
                m.ai_chatgpt_step_3(),
                m.ai_chatgpt_step_4()
            ],
            note: m.ai_chatgpt_note(),
            href: "https://chatgpt.com/plugins",
            linkLabel: m.ai_chatgpt_open()
        }
    ];

    async function copy(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(m.ai_copy_success());
        } catch {
            toast.error(m.ai_copy_failed());
        }
    }
</script>

<svelte:head>
    <title>{m.ai_page_title()}</title>
    <meta name="description" content={m.ai_meta_description()} />

    <meta property="og:type" content="website" />
    <meta property="og:title" content={m.ai_page_title()} />
    <meta property="og:description" content={m.ai_meta_description()} />
    <meta property="og:url" content="https://when2meet.app/ai" />
    <meta property="og:site_name" content="when2meet.app" />

    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content={m.ai_page_title()} />
    <meta name="twitter:description" content={m.ai_meta_description()} />

    <meta name="robots" content="index, follow" />
</svelte:head>

{#snippet copyField(id: string, value: string)}
    <div class="flex gap-2">
        <Input
            {id}
            readonly
            {value}
            class="flex-1 font-mono text-sm"
            onfocus={(event) => event.currentTarget.select()}
        />
        <Button class="shrink-0" onclick={() => copy(value)}>
            <Copy />
            {m.ai_copy()}
        </Button>
    </div>
{/snippet}

<div class="mx-auto w-full max-w-3xl space-y-10 p-4 py-8">
    <header>
        <h1 class="text-3xl font-bold">{m.ai_title()}</h1>
        <p class="mt-2 text-muted-foreground">{m.ai_description()}</p>
        <div class="mt-6 space-y-2">
            <Label for="mcp-url">{m.ai_server_url_label()}</Label>
            {@render copyField("mcp-url", data.mcpUrl)}
        </div>
    </header>

    <section>
        <h2 class="mb-4 text-xl font-semibold">{m.ai_setup_title()}</h2>
        <Tabs.Root value="claude">
            <Tabs.List class="w-full">
                <Tabs.Trigger value="claude">Claude</Tabs.Trigger>
                <Tabs.Trigger value="chatgpt">ChatGPT</Tabs.Trigger>
                <Tabs.Trigger value="claude-code">Claude Code</Tabs.Trigger>
                <Tabs.Trigger value="other">{m.ai_tab_other()}</Tabs.Trigger>
            </Tabs.List>

            {#each hostedClients as client (client.value)}
                <Tabs.Content value={client.value} class="space-y-4 pt-2">
                    <ol class="list-decimal space-y-2 pl-5">
                        {#each client.steps as step (step)}
                            <li>{step}</li>
                        {/each}
                    </ol>
                    <p class="text-sm text-muted-foreground">{client.note}</p>
                    <Button
                        variant="outline"
                        href={client.href}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {client.linkLabel}
                        <ExternalLink />
                    </Button>
                </Tabs.Content>
            {/each}

            <Tabs.Content value="claude-code" class="pt-2">
                <ol class="list-decimal space-y-4 pl-5">
                    <li>
                        <Label for="claude-code-command" class="mb-2 text-base font-normal">
                            {m.ai_claude_code_step_1()}
                        </Label>
                        {@render copyField("claude-code-command", claudeCodeCommand)}
                    </li>
                    <li>{m.ai_claude_code_step_2()}</li>
                </ol>
            </Tabs.Content>

            <Tabs.Content value="other" class="space-y-4 pt-2">
                <p>{m.ai_other_description()}</p>
                <Button
                    variant="outline"
                    href="https://github.com/Nat1anWasTaken/when2meet#public-mcp-server"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    {m.ai_other_docs()}
                    <ExternalLink />
                </Button>
            </Tabs.Content>
        </Tabs.Root>
    </section>

    <section>
        <h2 class="mb-4 text-xl font-semibold">{m.ai_examples_title()}</h2>
        <div class="grid gap-4 md:grid-cols-3">
            {#each examples as example (example.title)}
                <Card.Root>
                    <Card.Header>
                        <example.icon class="mb-2 h-5 w-5 text-primary" />
                        <Card.Title>{example.title}</Card.Title>
                        <Card.Description>{example.prompt}</Card.Description>
                    </Card.Header>
                </Card.Root>
            {/each}
        </div>
    </section>

    <section>
        <h2 class="mb-2 text-xl font-semibold">{m.ai_control_title()}</h2>
        <p class="text-muted-foreground">
            {m.ai_control_permissions()}
            {m.oauth_safety_notice()}
            {m.ai_control_revoke()}
        </p>
        <Button variant="link" class="mt-1 h-auto p-0" href={localizeHref("/connections")}>
            {m.ai_control_manage()}
        </Button>
    </section>
</div>
