// O código importa sem extensão (resolvido pelo bundler); o Node exige `.ts`.
import { registerHooks } from 'node:module';

registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context);
        } catch (error) {
            if (!specifier.startsWith('.')) throw error;
            return nextResolve(`${specifier}.ts`, context);
        }
    },
});
