require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionsBitField
} = require('discord.js');

process.on('unhandledRejection', console.error);
process.on('uncaughtException', console.error);

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

// REGISTER COMMAND
const commands = [
  new SlashCommandBuilder()
    .setName('ban-estimate')
    .setDescription('Start ban estimate process')
    .toJSON()
];

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

(async () => {
  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );
  console.log('Slash command registered.');
})();

const userData = {};

client.on('interactionCreate', async (interaction) => {

  // STEP 1 - Slash command
  if (interaction.isChatInputCommand() && interaction.commandName === 'ban-estimate') {

    const reasonMenu = new StringSelectMenuBuilder()
      .setCustomId('reason')
      .setPlaceholder('Select ban reason')
      .addOptions([
        { label: 'Enforcement', value: 'enforcement' },
        { label: 'Child Exploitation', value: 'child' },
        { label: 'Terrorism', value: 'terror' },
        { label: 'Stolen Limiteds', value: 'limiteds' },
        { label: 'Chargeback', value: 'chargeback' },
        { label: 'Sexual Content', value: 'sexual' },
        { label: 'Other', value: 'other' },
      ]);

    await interaction.reply({
      content: 'Select ban reason:',
      components: [new ActionRowBuilder().addComponents(reasonMenu)],
      ephemeral: true
    });
  }

  // STEP 2 - Reason selected
  if (interaction.isStringSelectMenu() && interaction.customId === 'reason') {

    userData[interaction.user.id] = { reason: interaction.values[0] };

    const euMenu = new StringSelectMenuBuilder()
      .setCustomId('eu')
      .setPlaceholder('Are you in the EU?')
      .addOptions([
        { label: 'Yes', value: 'yes' },
        { label: 'No', value: 'no' }
      ]);

    await interaction.reply({
      content: 'EU status:',
      components: [new ActionRowBuilder().addComponents(euMenu)],
      ephemeral: true
    });
  }

  // STEP 3 - EU selected
  if (interaction.isStringSelectMenu() && interaction.customId === 'eu') {

    userData[interaction.user.id].eu = interaction.values[0];

    const midrMenu = new StringSelectMenuBuilder()
      .setCustomId('midr')
      .setPlaceholder('MIDR Status (Mandatory Initiation Dispute Resolution)')
      .addOptions([
        { label: 'MIDR Submitted / Rejected', value: 'yes' },
        { label: 'No MIDR Submitted', value: 'no' }
      ]);

    await interaction.reply({
      content: 'Select MIDR status:',
      components: [new ActionRowBuilder().addComponents(midrMenu)],
      ephemeral: true
    });
  }

  // STEP 4 - MIDR selected (THIS WILL NOT BREAK)
  if (interaction.isStringSelectMenu() && interaction.customId === 'midr') {

    userData[interaction.user.id].midr = interaction.values[0];

    const modal = new ModalBuilder()
      .setCustomId('details')
      .setTitle('Ban Details');

    const why = new TextInputBuilder()
      .setCustomId('why')
      .setLabel('Why do you believe you were banned?')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const events = new TextInputBuilder()
      .setCustomId('events')
      .setLabel('Events leading to the ban')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    modal.addComponents(
      new ActionRowBuilder().addComponents(why),
      new ActionRowBuilder().addComponents(events)
    );

    await interaction.showModal(modal);
  }

  // STEP 5 - Modal submit → calculate estimate
  if (interaction.isModalSubmit() && interaction.customId === 'details') {

    const data = userData[interaction.user.id];

    data.why = interaction.fields.getTextInputValue('why');
    data.events = interaction.fields.getTextInputValue('events');

    let price = 50;

    switch (data.reason) {
      case 'child':
      case 'terror':
        price = 60;
        break;
      case 'limiteds':
        price = 90;
        break;
      case 'chargeback':
        price = 110;
        break;
      case 'sexual':
        price = 40;
        break;
      default:
        price = 50;
    }

    if (data.eu === 'no') {
      if (data.reason === 'sexual') price += 60;
      else price += 20;
    }

    if (data.midr === 'yes' && data.reason !== 'sexual') {
      price += 10;
    }

    data.price = price;

    const ticketButton = new ButtonBuilder()
      .setCustomId('ticket')
      .setLabel('Open Human Agent Ticket')
      .setStyle(ButtonStyle.Primary);

    await interaction.reply({
      content: `Estimated price: **$${price}**\nThis is an estimate. A Human Agent will review your case.`,
      components: [new ActionRowBuilder().addComponents(ticketButton)],
      ephemeral: true
    });
  }

  // STEP 6 - Ticket creation
  if (interaction.isButton() && interaction.customId === 'ticket') {

    const data = userData[interaction.user.id];
    if (!data) return;

    const guild = interaction.guild;

    const channel = await guild.channels.create({
      name: `ticket-${interaction.user.username}`,
      type: ChannelType.GuildText,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }
      ]
    });

    await channel.send(
      `User: ${interaction.user}\nReason: ${data.reason}\nEU: ${data.eu}\nMIDR: ${data.midr}\nWhy: ${data.why}\nEvents: ${data.events}\nEstimated: $${data.price}`
    );

    await interaction.reply({ content: 'Ticket created.', ephemeral: true });
  }

});

client.login(process.env.TOKEN);