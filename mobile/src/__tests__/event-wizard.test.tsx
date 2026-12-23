import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Gym } from '@/api/types';
import { EventWizard, type WizardSubmit } from '@/components/event-wizard';
import { type EventForm, defaultForm } from '@/lib/event-form';

type FieldProps = { label: string; value: Date; onChange: (d: Date) => void; minimumDate?: Date };
type MapEvent = { nativeEvent: { coordinate: { latitude: number; longitude: number } } };

const mockFields: Record<string, FieldProps> = {};
jest.mock('@/components/date-time-field', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    DateTimeField: (props: FieldProps) => {
      mockFields[props.label] = props;
      return <Text>{props.label}</Text>;
    },
  };
});

const mockMap: { onPress?: (e: MapEvent) => void; onDragEnd?: (e: MapEvent) => void; coordinate?: object } = {};
jest.mock('@/components/map', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ children, onPress }: { children?: React.ReactNode; onPress: (e: MapEvent) => void }) => {
      mockMap.onPress = onPress;
      return <View testID="mapview">{children}</View>;
    },
    Marker: ({ onDragEnd, coordinate }: { onDragEnd: (e: MapEvent) => void; coordinate: object }) => {
      mockMap.onDragEnd = onDragEnd;
      mockMap.coordinate = coordinate;
      return null;
    },
  };
});

jest.mock('@/api/queries', () => ({
  useModalities: () => ({ data: [{ id: 1, slug: 'bjj', name: 'Jiu-Jitsu', category: 'grappling', ranks: [] }] }),
  useEquipment: () => ({
    data: [
      { id: 1, slug: 'kimono', name: 'Kimono' },
      { id: 2, slug: 'bucal', name: 'Protetor bucal' },
    ],
  }),
}));

const gym = {
  id: 'g1',
  name: 'Leão BJJ',
  street: 'Rua Um',
  number: '10',
  neighborhood: 'Manilha',
  city: 'Itaboraí',
  state: 'RJ',
  location: { lat: -22.74, lng: -42.86 },
} as unknown as Gym;
const GYM_ADDRESS = 'Rua Um, 10 · Manilha · Itaboraí/RJ';

// Sexta, 1/12/2090: o padrão cai no sábado, 2/12/2090, às 15h
const valid = (patch: Partial<EventForm> = {}): EventForm => ({
  ...defaultForm(new Date(2090, 11, 1, 10, 0)),
  title: 'Open Mat de sábado',
  modality_ids: [1],
  ...patch,
});

type Options = { form?: EventForm; mode?: 'create' | 'edit'; isDraft?: boolean };
async function open({ form = valid(), mode = 'create', isDraft }: Options = {}) {
  const onSubmit = jest.fn<ReturnType<WizardSubmit>, Parameters<WizardSubmit>>().mockResolvedValue(undefined);
  await render(<EventWizard gym={gym} initial={form} mode={mode} isDraft={isDraft} onSubmit={onSubmit} />);
  return onSubmit;
}
const press = (text: string) => fireEvent.press(screen.getByText(text));
/** Toca sem esperar o envio terminar (fireEvent aguardaria a promise do onPress). */
const pressWithoutWaiting = (name: string) =>
  act(async () => {
    screen.getByRole('button', { name }).props.onClick({});
  });
const next = async (times = 1) => {
  for (let i = 0; i < times; i++) await press('Próximo');
};
const toggle = (index: number, on: boolean) => fireEvent(screen.getAllByRole('switch')[index], 'valueChange', on);
const pick = (label: string, date: Date) => act(async () => mockFields[label].onChange(date));
const at = (latitude: number, longitude: number): MapEvent => ({ nativeEvent: { coordinate: { latitude, longitude } } });

/** Vai do passo atual até a revisão, publica e devolve o formulário enviado. */
async function publishFrom(step: number, onSubmit: jest.Mock): Promise<EventForm> {
  await next(5 - step);
  await press('Publicar');
  expect(onSubmit).toHaveBeenCalledTimes(1);
  return onSubmit.mock.calls[0][0];
}

describe('navegação do assistente', () => {
  it('só avança com o passo válido e "Voltar" limpa o erro', async () => {
    await open({ form: valid({ price_type: 'day_use' }) });
    expect(screen.getByText('1/6 · Treino')).toBeTruthy();
    expect(screen.queryByText('Voltar')).toBeNull();
    await next(4);
    expect(screen.getByText('4/6 · Acesso')).toBeTruthy();
    expect(screen.getByText('Informe o valor do day use.')).toBeTruthy();
    await press('Voltar');
    expect(screen.getByText('3/6 · Local')).toBeTruthy();
    expect(screen.queryByText('Informe o valor do day use.')).toBeNull();
  });

  it('a barra só pula para passos anteriores', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Passo 3: Local'));
    expect(screen.getByText('1/6 · Treino')).toBeTruthy();
    await next(2);
    await fireEvent.press(screen.getByLabelText('Passo 1: Treino'));
    expect(screen.getByText('1/6 · Treino')).toBeTruthy();
  });
});

describe('salvar', () => {
  it('ao criar, oferece rascunho e publicação', async () => {
    const onSubmit = await open();
    await next(5);
    expect(screen.queryByText('Próximo')).toBeNull();
    expect(screen.queryByText('Salvar')).toBeNull();
    await press('Rascunho');
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Open Mat de sábado' }), false);
    await press('Publicar');
    expect(onSubmit).toHaveBeenLastCalledWith(expect.anything(), true);
  });

  it('ao editar, "Publicar" só aparece em rascunho', async () => {
    const onSubmit = await open({ mode: 'edit' });
    await next(5);
    expect(screen.queryByText('Publicar')).toBeNull();
    expect(screen.queryByText('Rascunho')).toBeNull();
    await press('Salvar');
    expect(onSubmit).toHaveBeenLastCalledWith(expect.anything(), false);
  });

  it('ao editar um rascunho, salva ou publica', async () => {
    const onSubmit = await open({ mode: 'edit', isDraft: true });
    await next(5);
    expect(screen.getByText('Salvar')).toBeTruthy();
    await press('Publicar');
    expect(onSubmit).toHaveBeenLastCalledWith(expect.anything(), true);
  });

  it('volta ao primeiro passo inválido em vez de enviar', async () => {
    const start = new Date(2090, 11, 2, 15, 0);
    const onSubmit = await open({ form: valid({ start }) });
    await next(5);
    start.setFullYear(2020); // o horário passou enquanto a pessoa revisava
    await press('Publicar');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('2/6 · Quando')).toBeTruthy();
    expect(screen.getByText('Escolha uma data e hora no futuro.')).toBeTruthy();
  });

  it('trava os botões enquanto salva e mostra a falha', async () => {
    const onSubmit = await open();
    let fail: (e: unknown) => void = () => {};
    onSubmit.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    await next(5);
    await pressWithoutWaiting('Publicar');
    expect(screen.queryByText('Publicar')).toBeNull(); // virou indicador de carregamento
    await press('Rascunho');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => fail(new Error('Sem conexão')));
    expect(screen.getByText('Sem conexão')).toBeTruthy();
    expect(screen.getByText('Publicar')).toBeTruthy();

    onSubmit.mockRejectedValueOnce('x');
    await press('Publicar');
    expect(screen.getByText('Não foi possível salvar.')).toBeTruthy();
  });
});

describe('série já iniciada', () => {
  const started = () => valid({ start: new Date(2020, 11, 5, 15, 0), repeat: true, by_weekday: ['SA'] });

  it('ao editar, passa por todos os passos e salva', async () => {
    const onSubmit = await open({ form: started(), mode: 'edit' });
    await next(3);
    await fireEvent.changeText(screen.getByPlaceholderText('Sem limite'), '30');
    await next(2);
    await press('Salvar');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ capacity: '30' }), false);
  });

  it('ao criar, a data passada continua bloqueada', async () => {
    await open({ form: started() });
    await next(2);
    expect(screen.getByText('2/6 · Quando')).toBeTruthy();
    expect(screen.getByText('Escolha uma data e hora no futuro.')).toBeTruthy();
  });
});

describe('quando', () => {
  it('data mantém a hora, hora mantém a data, e o dia único acompanha', async () => {
    const onSubmit = await open();
    await next();
    await pick('Data', new Date(2090, 11, 4, 9, 47));
    await pick('Início', new Date(2000, 0, 1, 19, 30, 12));
    await press('1h30');
    const form = await publishFrom(1, onSubmit);
    expect(form.start).toEqual(new Date(2090, 11, 4, 19, 30));
    expect(form.by_weekday).toEqual(['MO']);
    expect(form.duration_minutes).toBe(90);
  });

  it('com vários dias, mudar a data não mexe na repetição', async () => {
    const onSubmit = await open();
    await next();
    await toggle(0, true);
    await press('Ter');
    await press('Qua');
    await press('Ter');
    await pick('Data', new Date(2090, 11, 4));
    expect((await publishFrom(1, onSubmit)).by_weekday).toEqual(['SA', 'WE']);
  });

  it('a data final começa três meses depois e pode ser removida', async () => {
    const onSubmit = await open();
    await next();
    expect(screen.queryByText('Tem data para acabar')).toBeNull();
    await toggle(0, true);
    await toggle(1, true);
    expect(mockFields['Último dia'].value).toEqual(new Date(2091, 2, 2, 15, 0));
    expect(mockFields['Último dia'].minimumDate).toEqual(new Date(2090, 11, 2, 15, 0));
    await toggle(1, false);
    expect(screen.queryByText('Último dia')).toBeNull();
    expect(await publishFrom(1, onSubmit)).toMatchObject({ repeat: true, until: null });
  });
});

describe('local', () => {
  it('fora da academia, o pino parte dela e segue o toque e o arraste', async () => {
    const onSubmit = await open();
    await next(2);
    expect(screen.getByText(GYM_ADDRESS)).toBeTruthy();
    expect(screen.queryByTestId('mapview')).toBeNull();
    await toggle(0, false);
    expect(mockMap.coordinate).toEqual({ latitude: -22.74, longitude: -42.86 });
    await act(async () => mockMap.onPress?.(at(-22.9, -43.1)));
    expect(mockMap.coordinate).toEqual({ latitude: -22.9, longitude: -43.1 });
    await act(async () => mockMap.onDragEnd?.(at(-23, -43.2)));
    expect(await publishFrom(2, onSubmit)).toMatchObject({ use_gym_location: false, location: { lat: -23, lng: -43.2 } });
  });

  it('voltar para a academia descarta o pino', async () => {
    const onSubmit = await open({ form: valid({ use_gym_location: false, location: { lat: 1, lng: 2 } }) });
    await next(2);
    await toggle(0, true);
    expect(await publishFrom(2, onSubmit)).toMatchObject({ use_gym_location: true, location: null });
  });
});

describe('acesso, equipamentos e revisão', () => {
  it('vagas só aceita números e o valor só aparece em day use', async () => {
    const onSubmit = await open();
    await next(3);
    expect(screen.queryByText('Valor do day use (R$)')).toBeNull();
    await press('Day use');
    await fireEvent.changeText(screen.getByPlaceholderText('30'), '25');
    await fireEvent.changeText(screen.getByPlaceholderText('Sem limite'), '2a0');
    await press('Sob aprovação');
    expect(screen.getByText('Cada atleta pede para participar e você aprova ou recusa.')).toBeTruthy();
    expect(await publishFrom(3, onSubmit)).toMatchObject({
      price_type: 'day_use',
      price: '25',
      capacity: '20',
      access_mode: 'approval_required',
    });
  });

  it('equipamento alterna: não pedir → opcional → obrigatório → não pedir', async () => {
    const onSubmit = await open();
    await next(4);
    await fireEvent.press(screen.getByLabelText('Kimono: Não pedir'));
    await fireEvent.press(screen.getByLabelText('Protetor bucal: Não pedir'));
    await fireEvent.press(screen.getByLabelText('Kimono: Opcional'));
    await fireEvent.press(screen.getByLabelText('Protetor bucal: Opcional'));
    await fireEvent.press(screen.getByLabelText('Protetor bucal: Obrigatório'));
    expect(screen.getByLabelText('Protetor bucal: Não pedir')).toBeTruthy();
    expect((await publishFrom(4, onSubmit)).equipment).toEqual([{ equipment_id: 1, is_required: true }]);
  });

  it('a revisão resume o treino completo', async () => {
    await open({
      form: valid({
        repeat: true,
        by_weekday: ['SA', 'WE'],
        until: new Date(2091, 2, 2),
        use_gym_location: false,
        location: { lat: 1, lng: 2 },
        capacity: '20',
        equipment: [
          { equipment_id: 2, is_required: true },
          { equipment_id: 1, is_required: false },
        ],
      }),
    });
    await next(5);
    expect(screen.getByText('Open Mat · Todos os níveis')).toBeTruthy();
    expect(screen.getByText('Sábado, 2 de dez, 15h às 17h Repete toda qua, sáb até Sexta, 2 de mar')).toBeTruthy();
    expect(screen.getByText('Ponto marcado no mapa')).toBeTruthy();
    expect(screen.getByText('20')).toBeTruthy();
    expect(screen.getByText('Protetor bucal (obrigatório), Kimono')).toBeTruthy();
  });

  it('a revisão usa a academia e omite o que não foi pedido', async () => {
    await open();
    await next(5);
    expect(screen.getByText(GYM_ADDRESS)).toBeTruthy();
    expect(screen.getByText('Sem limite')).toBeTruthy();
    expect(screen.queryByText('Equipamentos')).toBeNull();
    expect(screen.queryByText(/Repete toda/)).toBeNull();
  });
});
