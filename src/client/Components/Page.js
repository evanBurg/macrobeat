import React from "react";
import { Heading } from "./ui";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import { UserAvatar } from "./avatar";

const Row = props => {
  return <div className="mb-row" style={props.style}>{props.children}</div>;
};

const PageHead = ({ heading }) => (
  <AppContext.Consumer>
    {context => (
      <div className="mb-page-head">
        <Heading size="md" className="mb-page-title">{heading}</Heading>
        {context.loading ? (
          <Loader />
        ) : (
          <button type="button" className="mb-page-avatar" aria-label="Settings" title="Settings" onClick={() => context.settingsOpen(true)}>
            <UserAvatar id={context.User.id} name={context.User.user} version={context.User.avatarVersion} size={40} />
          </button>
        )}
      </div>
    )}
  </AppContext.Consumer>
);

const Page = props => (
  <div className="mb-page" style={props.style}>
    <PageHead heading={props.heading} />
    {props.children}
  </div>
);

export { Row, Page, PageHead };

export default Page;
