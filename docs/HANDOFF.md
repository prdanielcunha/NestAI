# NestAI: guia de continuidade

Retrato documental de 17/12/2026. O [README](../README.md) e os documentos do produto continuam canônicos. Este guia não certifica publicação em produção nem completa lacunas sem fonte.

## Produto e limites
Camada central de IA, contratos de capabilities, provedores e telemetria. Recursos pagos e alteração de política de custo não são efeito colateral de integração.

## Fontes e estado
[Blueprint](NESTAI_MASTER_BLUEPRINT.md) · [Matriz de implementação](BLUEPRINT_IMPLEMENTATION_MATRIX.md) · [Checklist de release](RELEASE_CHECKLIST.md). Migração de código em main não prova certificação ao vivo por app; o README registra FREE_ONLY como política operacional.

## Próximo passo e aceite
Ao retomar, confirme a política vigente, o caso autorizado, fallback e controles de quota; depois valide um consumidor com credenciais administradas fora do Git. Distinga teste de integração, publicação da runtime e aceite em cada app.

## Como trabalhar
Leia o AGENTS, confirme a implementação e os testes do módulo e faça a menor alteração necessária. Diferencie planejado, integrado, publicado e validado no ambiente real. Não copie segredos ou dados privados para a documentação. Não altere release, cobrança ou integrações sem escopo explícito.
