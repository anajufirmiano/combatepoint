import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { TextField } from '@/components/ui';

function PasswordForm() {
  const [value, setValue] = useState('');
  return <TextField label="Senha" secureTextEntry value={value} onChangeText={setValue} />;
}

describe('campo de senha', () => {
  it('começa oculto e o olho alterna entre mostrar e ocultar sem apagar o texto', async () => {
    await render(<PasswordForm />);
    const input = screen.getByLabelText('Senha');
    await fireEvent.changeText(input, 'segredo123');
    expect(screen.getByLabelText('Senha').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha').props.secureTextEntry).toBe(false);
    expect(screen.getByLabelText('Senha').props.value).toBe('segredo123');

    await fireEvent.press(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(screen.getByLabelText('Senha').props.secureTextEntry).toBe(true);
    expect(screen.getByLabelText('Senha').props.value).toBe('segredo123');
  });

  it('campos que não são de senha não têm o olho', async () => {
    await render(<TextField label="E-mail" value="" onChangeText={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Mostrar senha' })).toBeNull();
    expect(screen.getByLabelText('E-mail').props.secureTextEntry).toBeFalsy();
  });
});
