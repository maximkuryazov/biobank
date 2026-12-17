"use client";

import { Box, Button, Field, Input, Text, VStack } from "@chakra-ui/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      await login(username, password);
      router.push("/");
    } catch (err: any) {
      setError(err.message || "Ошибка входа. Проверьте логин и пароль.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box
      width="full"
      maxW="400px"
      mx="auto"
      mt="20"
      p="8"
      bg="white"
      borderRadius="lg"
      boxShadow="lg"
    >
      <VStack gap="6" align="stretch">
        <VStack gap="2" align="center">
          <Text fontSize="2xl" fontWeight="bold" color="gray.900">
            Вход в систему
          </Text>
          <Text fontSize="sm" color="gray.600">
            Введите логин и пароль для доступа
          </Text>
        </VStack>

        <form onSubmit={handleSubmit}>
          <VStack gap="4" align="stretch">
            <Field.Root>
              <Field.Label>Логин</Field.Label>
              <Input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Введите логин"
                required
                disabled={isLoading}
              />
            </Field.Root>

            <Field.Root>
              <Field.Label>Пароль</Field.Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите пароль"
                required
                disabled={isLoading}
              />
            </Field.Root>

            {error && (
              <Box
                p="3"
                bg="red.50"
                borderWidth="1px"
                borderColor="red.200"
                borderRadius="md"
              >
                <Text fontSize="sm" color="red.600">
                  {error}
                </Text>
              </Box>
            )}

            <Button
              type="submit"
              width="full"
              colorScheme="blue"
              loading={isLoading}
              disabled={isLoading}
            >
              Войти
            </Button>
          </VStack>
        </form>

        <Box pt="4" borderTopWidth="1px" borderColor="gray.200"></Box>
      </VStack>
    </Box>
  );
}
